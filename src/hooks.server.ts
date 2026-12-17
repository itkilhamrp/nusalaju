// Copyright (C) 2026 Nusalaju Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { randomUUID } from 'node:crypto';
import { error, isHttpError, redirect } from '@sveltejs/kit';
import type { Handle, HandleServerError, ServerInit } from '@sveltejs/kit/hooks';
import { building } from '$app/env';
import { normalizeLocale } from '#lib/i18n/index.ts';
import {
	LOCALE_COOKIE_NAME,
	SESSION_COOKIE_NAME,
	SESSION_REFRESH_INTERVAL_MS
} from '#lib/server/auth/constants.ts';
import {
	clearSessionCookie,
	computeSessionExpiry,
	hashSessionToken
} from '#lib/server/auth/session.ts';
import { getEnv } from '#lib/server/config/env.ts';
import { isAppError } from '#lib/server/errors.ts';
import { logger } from '#lib/server/logger.ts';
import { getRepository } from '#lib/server/repositories/index.ts';
import { runStartupMigrationsWithRetry } from '#lib/server/db/migrations.ts';
import { toSafeUser } from '#lib/server/services/user.service.ts';
import { startSweeper } from '#lib/server/services/sweeper.service.ts';
import { buildMaintenanceResponse, getMaintenanceState } from '#lib/server/services/system-runtime.service.ts';
import { isHttpsClientRequest, verifyCsrfOrigin } from '#lib/server/security/csrf.ts';
import { recordHttpTraffic } from '#lib/server/telemetry/traffic.service.ts';

const TICKET_ROUTE_RE = /^\/bookings\/[^/]+\/ticket\/?$/;
const SUPPORT_THREAD_ROUTE_RE = /^\/support\/[^/]+/;

const CSP_HEADER = [
	"default-src 'self'",
	"script-src 'self' 'unsafe-inline'",
	"style-src 'self' 'unsafe-inline'",
	"img-src 'self' data: blob:",
	"font-src 'self' data:",
	"connect-src 'self'",
	"media-src 'self' blob:",
	"object-src 'none'",
	"base-uri 'self'",
	"form-action 'self'",
	"frame-ancestors 'none'"
].join('; ');

function wantsHtml(request: Request): boolean {
	const accept = request.headers.get('accept') ?? '';
	return accept.includes('text/html');
}

function forbiddenResponse(request: Request): Response {
	if (wantsHtml(request)) {
		throw error(403, 'FORBIDDEN');
	}
	return new Response(JSON.stringify({ code: 'FORBIDDEN' }), {
		status: 403,
		headers: { 'content-type': 'application/json' }
	});
}

export const init: ServerInit = async () => {
	if (building) return;
	const env = getEnv();
	logger.info('Server initialized', {
		dataSource: env.DATA_SOURCE,
		version: env.APP_VERSION,
		timeZone: env.APP_TIMEZONE,
		runMigrationsOnStart: env.RUN_MIGRATIONS_ON_START
	});
	if (env.DATA_SOURCE === 'postgres' && env.RUN_MIGRATIONS_ON_START) {
		try {
			const applied = await runStartupMigrationsWithRetry(env.DATABASE_URL);
			logger.info('PostgreSQL startup migrations verified', {
				appliedCount: applied.length,
				applied
			});
		} catch (err) {
			logger.error('Fatal: PostgreSQL startup migrations failed', {
				error: err instanceof Error ? err.message : String(err)
			});
			throw err;
		}
	}
	startSweeper(30_000);
};

export const handle: Handle = async ({ event, resolve }) => {
	const env = getEnv();
	event.locals.requestId = randomUUID();
	event.locals.timeZone = env.APP_TIMEZONE;
	event.locals.locale = normalizeLocale(
		event.cookies.get(LOCALE_COOKIE_NAME),
		env.DEFAULT_LOCALE
	);
	event.locals.user = null;
	event.locals.sessionId = null;

	// Dual-access CSRF verification (supports simultaneous LAN HTTP + Cloudflare Tunnel HTTPS)
	const csrfCheck = verifyCsrfOrigin(event.request, env, event.url);
	if (!csrfCheck.allowed) {
		logger.warn('CSRF origin check rejected request', {
			requestId: event.locals.requestId,
			method: event.request.method,
			path: event.url.pathname,
			reason: csrfCheck.reason
		});
		return new Response(
			JSON.stringify({ code: 'CSRF_FORBIDDEN', message: 'Cross-site request forbidden' }),
			{ status: 403, headers: { 'content-type': 'application/json' } }
		);
	}

	const rawToken = event.cookies.get(SESSION_COOKIE_NAME);
	if (rawToken) {
		try {
			const repo = getRepository();
			const found = await repo.findSessionByTokenHash(hashSessionToken(rawToken));
			if (found && found.user.isActive) {
				event.locals.user = toSafeUser(found.user);
				event.locals.sessionId = found.session.id;
				const now = new Date();
				if (now.getTime() - found.session.lastSeenAt.getTime() >= SESSION_REFRESH_INTERVAL_MS) {
					const newExpiry = computeSessionExpiry(now);
					await repo.touchSession(found.session.id, now, newExpiry);
				}
			} else {
				clearSessionCookie(event.cookies, event.request);
			}
		} catch (err) {
			logger.warn('Session lookup failed', { requestId: event.locals.requestId, error: err });
		}
	}

	const pathname = event.url.pathname;
	const user = event.locals.user;

	// Force password change for temporary passwords
	if (
		user?.mustChangePassword &&
		pathname !== '/account/password' &&
		pathname !== '/logout' &&
		!pathname.startsWith('/api/')
	) {
		throw redirect(303, '/account/password');
	}

	const requestStartMs = performance.now();

	// Maintenance Mode enforcement (Super Admin, /login, /logout, /api/health, and static assets bypass safely)
	if (getMaintenanceState().enabled) {
		const isBypassedPath =
			pathname.startsWith('/super-admin') ||
			pathname.startsWith('/api/super-admin') ||
			pathname === '/api/health' ||
			pathname === '/login' ||
			pathname === '/logout' ||
			pathname.startsWith('/_app/') ||
			pathname.startsWith('/images/') ||
			pathname.startsWith('/favicon.');
		if (!isBypassedPath && user?.role !== 'super_admin') {
			const maintResp = buildMaintenanceResponse(event.locals.locale, wantsHtml(event.request));
			recordHttpTraffic(event.request.method, pathname, maintResp.status, performance.now() - requestStartMs);
			return maintResp;
		}
	}

	// Route-level RBAC enforcement (defense-in-depth alongside action guards)
	if (pathname.startsWith('/super-admin') || pathname.startsWith('/api/super-admin')) {
		if (!user) {
			if (pathname.startsWith('/api/')) {
				return new Response(JSON.stringify({ code: 'UNAUTHENTICATED' }), {
					status: 401,
					headers: { 'content-type': 'application/json' }
				});
			}
			throw redirect(303, `/login?redirectTo=${encodeURIComponent(pathname)}`);
		}
		if (user.role !== 'super_admin') {
			return forbiddenResponse(event.request);
		}
	} else if (pathname.startsWith('/admin')) {
		if (!user) throw redirect(303, `/login?redirectTo=${encodeURIComponent(pathname)}`);
		if (user.role !== 'admin') {
			return forbiddenResponse(event.request);
		}
	} else if (pathname.startsWith('/staff')) {
		if (!user) throw redirect(303, `/login?redirectTo=${encodeURIComponent(pathname)}`);
		if (user.role !== 'staff' && user.role !== 'admin') {
			return forbiddenResponse(event.request);
		}
	} else if (SUPPORT_THREAD_ROUTE_RE.test(pathname)) {
		if (!user) throw redirect(303, `/login?redirectTo=${encodeURIComponent(pathname)}`);
	} else if (pathname.startsWith('/bookings') || pathname.startsWith('/account')) {
		if (!user) throw redirect(303, `/login?redirectTo=${encodeURIComponent(pathname)}`);
		const isTicketRoute = TICKET_ROUTE_RE.test(pathname);
		const isStaffOrAdmin = user.role === 'staff' || user.role === 'admin';
		if (
			pathname.startsWith('/bookings') &&
			user.role !== 'customer' &&
			!(isTicketRoute && isStaffOrAdmin)
		) {
			return forbiddenResponse(event.request);
		}
	}

	const response = await resolve(event, {
		transformPageChunk: ({ html }) => html.replace('%lang%', event.locals.locale)
	});
	if (
		event.request.method === 'GET' &&
		response.status === 200 &&
		(pathname.startsWith('/images/') || pathname.startsWith('/favicon.')) &&
		!response.headers.has('Cache-Control')
	) {
		response.headers.set('Cache-Control', 'public, max-age=604800, stale-while-revalidate=86400');
	}
	response.headers.set('X-Content-Type-Options', 'nosniff');
	response.headers.set('Referrer-Policy', 'same-origin');
	response.headers.set('X-Frame-Options', 'DENY');
	response.headers.set('Cross-Origin-Opener-Policy', 'same-origin');
	response.headers.set(
		'Permissions-Policy',
		'camera=(self), microphone=(), geolocation=(), payment=()'
	);
	response.headers.set('Content-Security-Policy', CSP_HEADER);
	if (isHttpsClientRequest(event.request)) {
		response.headers.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
	}
	recordHttpTraffic(event.request.method, pathname, response.status, performance.now() - requestStartMs);
	return response;
};

export const handleError: HandleServerError = ({ error: err, event, kind }) => {
	if (isAppError(err)) {
		return {
			status: err.httpStatus,
			code: err.code,
			message: err.code,
			details: err.details
		};
	}
	if (
		isHttpError(err) ||
		(err !== null &&
			typeof err === 'object' &&
			'status' in err &&
			typeof (err as { status: unknown }).status === 'number' &&
			(err as { status: number }).status >= 400 &&
			(err as { status: number }).status < 500)
	) {
		const errObj = err as {
			status: number;
			code?: string;
			message?: string;
			body?: { code?: string; message?: string };
		};
		const code = (errObj.code ??
			errObj.body?.code ??
			errObj.message ??
			errObj.body?.message ??
			(errObj.status === 404 ? 'NOT_FOUND' : 'FORBIDDEN')) as NonNullable<App.Error['code']>;
		return {
			status: errObj.status,
			code,
			message: code
		};
	}
	logger.error('Unhandled server error', {
		requestId: event.locals.requestId,
		path: event.url.pathname,
		error: err
	});
	return {
		status: kind === 'framework' ? 404 : 500,
		code: kind === 'framework' ? 'NOT_FOUND' : 'INTERNAL',
		message: kind === 'framework' ? 'NOT_FOUND' : 'INTERNAL'
	};
};

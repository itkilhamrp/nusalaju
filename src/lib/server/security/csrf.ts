// Copyright (C) 2026 Nusalaju Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { AppEnv } from '../config/env.ts';

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

function parseOriginHeader(raw: string | null | undefined): string | null {
	if (!raw) return null;
	try {
		const url = new URL(raw.trim());
		if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
		return url.origin;
	} catch {
		return null;
	}
}

function extractFirstHeaderValue(value: string | null): string | null {
	if (!value) return null;
	const first = value.split(',')[0]?.trim();
	return first ? first : null;
}

/**
 * Determines whether the incoming client request arrived over HTTPS
 * (either directly via TLS or through a trusted proxy such as Cloudflare Tunnel).
 *
 * Returns `false` for plain LAN HTTP requests (e.g. `http://192.168.130.35:3000`)
 * that carry neither `X-Forwarded-Proto: https` nor Cloudflare's `CF-Visitor` HTTPS marker.
 */
export function isHttpsClientRequest(request: Request): boolean {
	const xfProto = extractFirstHeaderValue(request.headers.get('x-forwarded-proto'))?.toLowerCase();
	if (xfProto === 'https') return true;
	if (xfProto === 'http') return false;

	const cfVisitor = request.headers.get('cf-visitor');
	if (cfVisitor) {
		try {
			const parsed = JSON.parse(cfVisitor) as { scheme?: unknown };
			if (parsed.scheme === 'https') return true;
			if (parsed.scheme === 'http') return false;
		} catch {
			// Ignore malformed CF-Visitor header and continue fallback checks
		}
	}

	// Only fall back to request.url protocol when no proxy headers contradict it
	try {
		const url = new URL(request.url);
		if (url.protocol === 'https:') {
			const host = request.headers.get('host')?.toLowerCase() ?? '';
			const xfHost = extractFirstHeaderValue(request.headers.get('x-forwarded-host'))?.toLowerCase();
			// In adapter-node without X-Forwarded-Proto, plain LAN HTTP requests have no xfProto/xfHost
			if (!xfHost && !cfVisitor && host && !host.endsWith('.trycloudflare.com')) {
				return false;
			}
			return true;
		}
		return false;
	} catch {
		return false;
	}
}

/**
 * Computes the effective `<scheme>://<host>` origin for the current request,
 * supporting simultaneous LAN HTTP (`http://192.168.130.35:3000`) and
 * Cloudflare Tunnel HTTPS (`https://*.trycloudflare.com` or custom domain).
 */
export function getEffectiveRequestOrigin(request: Request, fallbackUrl?: URL): string {
	const scheme = isHttpsClientRequest(request) ? 'https' : 'http';
	const xfHost = extractFirstHeaderValue(request.headers.get('x-forwarded-host'));
	const host = xfHost ?? request.headers.get('host')?.trim() ?? fallbackUrl?.host;
	if (host) {
		return `${scheme}://${host}`;
	}
	if (fallbackUrl) {
		return `${scheme}://${fallbackUrl.host}`;
	}
	return new URL(request.url).origin;
}

export interface CsrfCheckResult {
	allowed: boolean;
	reason?: string;
}

/**
 * Verifies same-origin / trusted-origin integrity for state-changing requests.
 * Allows dual-access (LAN HTTP + Cloudflare Tunnel HTTPS) on a single container
 * while rejecting cross-site CSRF submissions with `403`.
 */
export function verifyCsrfOrigin(
	request: Request,
	env: Pick<AppEnv, 'ORIGIN' | 'TRUSTED_ORIGINS'>,
	fallbackUrl?: URL
): CsrfCheckResult {
	const method = request.method.toUpperCase();
	if (!MUTATING_METHODS.has(method)) {
		return { allowed: true };
	}

	const rawOrigin = request.headers.get('origin');
	const secFetchSite = request.headers.get('sec-fetch-site')?.trim().toLowerCase();

	if (!rawOrigin) {
		// Reject explicit browser cross-site requests lacking Origin
		if (secFetchSite === 'cross-site') {
			return { allowed: false, reason: 'cross-site sec-fetch-site without origin' };
		}
		// Non-browser clients (e.g. curl health/API checks) or same-origin requests without Origin
		return { allowed: true };
	}

	const submittedOrigin = parseOriginHeader(rawOrigin);
	if (!submittedOrigin) {
		return { allowed: false, reason: 'invalid origin header' };
	}

	const allowedOrigins = new Set<string>();
	allowedOrigins.add(getEffectiveRequestOrigin(request, fallbackUrl));

	// Also allow exact Host match with current request scheme when X-Forwarded-Host differs
	const hostHeader = request.headers.get('host')?.trim();
	if (hostHeader) {
		const scheme = isHttpsClientRequest(request) ? 'https' : 'http';
		allowedOrigins.add(`${scheme}://${hostHeader}`);
	}

	if (env.ORIGIN) {
		const parsedEnvOrigin = parseOriginHeader(env.ORIGIN);
		if (parsedEnvOrigin) allowedOrigins.add(parsedEnvOrigin);
	}

	for (const trusted of env.TRUSTED_ORIGINS) {
		const parsedTrusted = parseOriginHeader(trusted);
		if (parsedTrusted) allowedOrigins.add(parsedTrusted);
	}

	if (allowedOrigins.has(submittedOrigin)) {
		return { allowed: true };
	}

	return {
		allowed: false,
		reason: `origin mismatch: ${submittedOrigin}`
	};
}

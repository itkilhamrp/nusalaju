// Copyright (C) 2026 Nusalaju Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { createHmac, randomBytes } from 'node:crypto';
import type { Cookies } from '@sveltejs/kit';
import { getEnv } from '../config/env.ts';
import { isHttpsClientRequest } from '../security/csrf.ts';
import { SESSION_COOKIE_NAME, SESSION_TTL_MS } from './constants.ts';

export function generateSessionToken(): string {
	return randomBytes(32).toString('base64url');
}

export function hashSessionToken(token: string): string {
	const env = getEnv();
	return createHmac('sha256', env.SESSION_SECRET).update(token).digest('hex');
}

export function isSecureCookie(requestOrUrl?: Request | URL): boolean {
	if (requestOrUrl instanceof Request) {
		return isHttpsClientRequest(requestOrUrl);
	}
	if (requestOrUrl instanceof URL) {
		return requestOrUrl.protocol === 'https:';
	}
	const env = getEnv();
	return Boolean(env.ORIGIN && env.ORIGIN.startsWith('https://'));
}

export function setSessionCookie(
	cookies: Cookies,
	token: string,
	expiresAt: Date,
	requestOrUrl?: Request | URL
): void {
	cookies.set(SESSION_COOKIE_NAME, token, {
		httpOnly: true,
		sameSite: 'lax',
		path: '/',
		secure: isSecureCookie(requestOrUrl),
		expires: expiresAt
	});
}

export function clearSessionCookie(cookies: Cookies, requestOrUrl?: Request | URL): void {
	cookies.delete(SESSION_COOKIE_NAME, {
		httpOnly: true,
		sameSite: 'lax',
		path: '/',
		secure: isSecureCookie(requestOrUrl)
	});
}

export function computeSessionExpiry(now: Date = new Date()): Date {
	return new Date(now.getTime() + SESSION_TTL_MS);
}

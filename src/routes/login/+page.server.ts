// Copyright (C) 2026 Transport Reservation Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { getEnv } from '#lib/server/config/env.ts';
import { loginWithPassword } from '#lib/server/services/user.service.ts';
import { setSessionCookie } from '#lib/server/auth/session.ts';
import { sanitizeRedirectTo } from '#lib/domain/redirect.ts';
import { actionError } from '#lib/server/http.ts';
import { enforceRateLimit, getClientIp } from '#lib/server/security/rate-limit.ts';

export const load: PageServerLoad = async ({ locals, url }) => {
	if (locals.user) {
		throw redirect(303, sanitizeRedirectTo(url.searchParams.get('redirectTo'), '/'));
	}
	const env = getEnv();
	return {
		redirectTo: sanitizeRedirectTo(url.searchParams.get('redirectTo'), '/'),
		isDemoMode: env.DATA_SOURCE === 'memory',
		passwordChanged: url.searchParams.get('passwordChanged') === '1'
	};
};

export const actions: Actions = {
	default: async (event) => {
		const { request, cookies, locals, setHeaders } = event;
		const fd = await request.formData();
		const redirectTo = sanitizeRedirectTo(String(fd.get('redirectTo') ?? ''), '/');
		const email = String(fd.get('email') ?? fd.get('identifier') ?? '')
			.trim()
			.toLowerCase();

		try {
			const ip = getClientIp(event);
			enforceRateLimit(`login:${ip}:${email}`, 10, 15 * 60_000, setHeaders);

			const { user, sessionToken, expiresAt } = await loginWithPassword({
				email,
				password: String(fd.get('password') ?? '')
			});
			setSessionCookie(cookies, sessionToken, expiresAt);

			if (redirectTo !== '/') {
				throw redirect(303, redirectTo);
			}
			if (user.role === 'super_admin') throw redirect(303, '/super-admin');
			if (user.role === 'admin') throw redirect(303, '/admin');
			if (user.role === 'staff') throw redirect(303, '/staff');
			throw redirect(303, '/');
		} catch (err) {
			if (err && typeof err === 'object' && 'status' in err && 'location' in err) {
				throw err;
			}
			return actionError(err, locals.requestId);
		}
	}
};

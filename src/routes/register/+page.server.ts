// Copyright (C) 2026 Transport Reservation Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { registerCustomer } from '#lib/server/services/user.service.ts';
import { setSessionCookie } from '#lib/server/auth/session.ts';
import { sanitizeRedirectTo } from '#lib/domain/redirect.ts';
import { AppError } from '#lib/server/errors.ts';
import { actionError } from '#lib/server/http.ts';
import { enforceRateLimit, getClientIp } from '#lib/server/security/rate-limit.ts';

export const load: PageServerLoad = async ({ locals, url }) => {
	if (locals.user) {
		throw redirect(303, sanitizeRedirectTo(url.searchParams.get('redirectTo'), '/'));
	}
	return {
		redirectTo: sanitizeRedirectTo(url.searchParams.get('redirectTo'), '/')
	};
};

export const actions: Actions = {
	default: async (event) => {
		const { request, cookies, locals, setHeaders } = event;
		const fd = await request.formData();
		const redirectTo = sanitizeRedirectTo(String(fd.get('redirectTo') ?? ''), '/');
		const password = String(fd.get('password') ?? '');
		const confirmPassword = String(fd.get('confirmPassword') ?? '');

		try {
			const ip = getClientIp(event);
			enforceRateLimit(`register:${ip}`, 5, 15 * 60_000, setHeaders);

			if (fd.has('confirmPassword') && confirmPassword !== password) {
				throw new AppError('PASSWORD_MISMATCH', 400);
			}
			const { sessionToken, expiresAt } = await registerCustomer({
				fullName: String(fd.get('name') ?? ''),
				email: String(fd.get('email') ?? ''),
				phone: String(fd.get('phone') ?? ''),
				password
			});
			setSessionCookie(cookies, sessionToken, expiresAt);
			throw redirect(303, redirectTo);
		} catch (err) {
			if (err && typeof err === 'object' && 'status' in err && 'location' in err) {
				throw err;
			}
			return actionError(err, locals.requestId);
		}
	}
};

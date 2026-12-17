// Copyright (C) 2026 Transport Reservation Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { changeOwnPassword } from '#lib/server/services/user.service.ts';
import { clearSessionCookie } from '#lib/server/auth/session.ts';
import { actionError } from '#lib/server/http.ts';
import { enforceRateLimit } from '#lib/server/security/rate-limit.ts';

export const load: PageServerLoad = async ({ locals }) => {
	if (!locals.user) {
		throw redirect(303, '/login?redirectTo=/account/password');
	}
	return {
		profile: locals.user
	};
};

export const actions: Actions = {
	default: async ({ request, locals, cookies, setHeaders }) => {
		if (!locals.user) {
			throw redirect(303, '/login?redirectTo=/account/password');
		}
		const fd = await request.formData();
		try {
			enforceRateLimit(`pwd:${locals.user.id}`, 8, 15 * 60_000, setHeaders);

			await changeOwnPassword(locals.user.id, {
				currentPassword: String(fd.get('currentPassword') ?? ''),
				newPassword: String(fd.get('newPassword') ?? ''),
				confirmPassword: String(fd.get('confirmPassword') ?? '')
			});
			clearSessionCookie(cookies);
			throw redirect(303, '/login?passwordChanged=1');
		} catch (err) {
			if (err && typeof err === 'object' && 'status' in err && 'location' in err) {
				throw err;
			}
			return actionError(err, locals.requestId);
		}
	}
};

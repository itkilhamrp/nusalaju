// Copyright (C) 2026 Transport Reservation Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { updateOwnProfile } from '#lib/server/services/user.service.ts';
import { actionError } from '#lib/server/http.ts';

export const load: PageServerLoad = async ({ locals }) => {
	if (!locals.user) {
		throw redirect(303, '/login?redirectTo=/account');
	}
	return { profile: locals.user };
};

export const actions: Actions = {
	default: async ({ request, locals }) => {
		if (!locals.user) {
			throw redirect(303, '/login?redirectTo=/account');
		}
		const fd = await request.formData();
		try {
			const updated = await updateOwnProfile(locals.user.id, {
				fullName: String(fd.get('name') ?? ''),
				phone: String(fd.get('phone') ?? '')
			});
			return { success: true, profile: updated };
		} catch (err) {
			return actionError(err, locals.requestId);
		}
	}
};

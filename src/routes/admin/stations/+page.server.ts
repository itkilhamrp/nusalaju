// Copyright (C) 2026 Transport Reservation Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { getRepository } from '#lib/server/repositories/index.ts';
import { createStation, updateStation } from '#lib/server/services/master-data.service.ts';
import { actionError } from '#lib/server/http.ts';

export const load: PageServerLoad = async () => {
	const repo = getRepository();
	const stations = await repo.listStations(false);
	return { stations };
};

export const actions: Actions = {
	create: async ({ request, locals }) => {
		if (!locals.user) throw redirect(303, '/login');
		const fd = await request.formData();
		try {
			await createStation(
				{
					code: String(fd.get('code') ?? ''),
					name: String(fd.get('name') ?? ''),
					city: String(fd.get('city') ?? ''),
					address: String(fd.get('address') ?? '').trim() || null
				},
				locals.user.id
			);
			return { success: true };
		} catch (err) {
			return actionError(err, locals.requestId);
		}
	},

	toggle: async ({ request, locals }) => {
		if (!locals.user) throw redirect(303, '/login');
		const fd = await request.formData();
		const id = String(fd.get('id') ?? '');
		try {
			await updateStation(
				id,
				{
					name: String(fd.get('name') ?? ''),
					city: String(fd.get('city') ?? ''),
					address: String(fd.get('address') ?? '').trim() || null,
					isActive: fd.get('isActive') === 'true'
				},
				locals.user.id
			);
			return { success: true };
		} catch (err) {
			return actionError(err, locals.requestId);
		}
	}
};

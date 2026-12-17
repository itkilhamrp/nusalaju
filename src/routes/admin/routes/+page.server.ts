// Copyright (C) 2026 Transport Reservation Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { getRepository } from '#lib/server/repositories/index.ts';
import { createRoute } from '#lib/server/services/master-data.service.ts';
import { actionError } from '#lib/server/http.ts';
import { isAppError } from '#lib/server/errors.ts';

export const load: PageServerLoad = async () => {
	const repo = getRepository();
	const [stations, routes] = await Promise.all([
		repo.listStations(false),
		repo.listRoutes(false)
	]);
	return { stations, routes };
};

export const actions: Actions = {
	create: async ({ request, locals }) => {
		if (!locals.user) throw redirect(303, '/login');
		const fd = await request.formData();
		const originStationId = String(fd.get('originStationId') ?? '');
		const destinationStationId = String(fd.get('destinationStationId') ?? '');
		const createReturn = fd.get('createReturn') === 'on';

		try {
			await createRoute(originStationId, destinationStationId, locals.user.id);
			let returnCreated = false;
			if (createReturn) {
				try {
					await createRoute(destinationStationId, originStationId, locals.user.id);
					returnCreated = true;
				} catch (revErr) {
					if (!isAppError(revErr) || revErr.code !== 'CONFLICT') {
						throw revErr;
					}
				}
			}
			return { created: true, returnCreated };
		} catch (err) {
			return actionError(err, locals.requestId);
		}
	},

	toggle: async ({ request, locals }) => {
		if (!locals.user) throw redirect(303, '/login');
		const fd = await request.formData();
		const repo = getRepository();
		try {
			await repo.updateRoute(String(fd.get('id') ?? ''), fd.get('isActive') === 'true');
			return { updated: true };
		} catch (err) {
			return actionError(err, locals.requestId);
		}
	}
};

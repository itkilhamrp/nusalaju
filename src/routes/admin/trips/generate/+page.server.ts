// Copyright (C) 2026 Transport Reservation Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { getRepository } from '#lib/server/repositories/index.ts';
import { confirmBulkTrips, previewBulkTrips } from '#lib/server/services/trip.service.ts';
import { actionError } from '#lib/server/http.ts';

export const load: PageServerLoad = async () => {
	const repo = getRepository();
	const [routes, stations, vehicles] = await Promise.all([
		repo.listRoutes(true),
		repo.listStations(false),
		repo.listVehicles(true)
	]);
	return { routes, stations, vehicles };
};

function parseBulkForm(fd: FormData) {
	const weekdays = fd
		.getAll('weekdays')
		.map((v) => Number(v))
		.filter((n) => Number.isInteger(n) && n >= 0 && n <= 6);
	const fares: Array<{ seatClass: string; priceIdr: number }> = [];
	const eco = Number(fd.get('fareEconomy') ?? 0);
	const biz = Number(fd.get('fareBusiness') ?? 0);
	const vip = Number(fd.get('fareVip') ?? 0);
	if (eco > 0) fares.push({ seatClass: 'economy', priceIdr: eco });
	if (biz > 0) fares.push({ seatClass: 'business', priceIdr: biz });
	if (vip > 0) fares.push({ seatClass: 'executive', priceIdr: vip });

	return {
		routeId: String(fd.get('routeId') ?? ''),
		vehicleId: String(fd.get('vehicleId') ?? ''),
		startDate: String(fd.get('startDate') ?? ''),
		endDate: String(fd.get('endDate') ?? ''),
		weekdays,
		departureTime: String(fd.get('departureTime') ?? ''),
		durationMinutes: Number(fd.get('durationMinutes') ?? 180),
		fares
	};
}

export const actions: Actions = {
	preview: async ({ request, locals }) => {
		if (!locals.user) throw redirect(303, '/login');
		const payload = parseBulkForm(await request.formData());
		try {
			const preview = await previewBulkTrips(payload);
			return { preview, payload };
		} catch (err) {
			return actionError(err, locals.requestId);
		}
	},

	confirm: async ({ request, locals }) => {
		if (!locals.user) throw redirect(303, '/login');
		const payload = parseBulkForm(await request.formData());
		try {
			const result = await confirmBulkTrips(payload, locals.user.id);
			return { confirmed: result };
		} catch (err) {
			return actionError(err, locals.requestId);
		}
	}
};

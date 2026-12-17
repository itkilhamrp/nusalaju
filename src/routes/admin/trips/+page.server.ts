// Copyright (C) 2026 Transport Reservation Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { getRepository } from '#lib/server/repositories/index.ts';
import { cancelTripWithBookings, createSingleTrip } from '#lib/server/services/trip.service.ts';
import { actionError, parsePageParam } from '#lib/server/http.ts';

export const load: PageServerLoad = async ({ url }) => {
	const repo = getRepository();
	const page = parsePageParam(url);
	const [trips, routes, stations, vehicles] = await Promise.all([
		repo.listTripsAdmin({ page, pageSize: 20 }),
		repo.listRoutes(true),
		repo.listStations(false),
		repo.listVehicles(true)
	]);
	return { trips, routes, stations, vehicles };
};

export const actions: Actions = {
	create: async ({ request, locals }) => {
		if (!locals.user) throw redirect(303, '/login');
		const fd = await request.formData();
		const fares: Array<{ seatClass: string; priceIdr: number }> = [];
		const eco = Number(fd.get('fareEconomy') ?? 0);
		const biz = Number(fd.get('fareBusiness') ?? 0);
		const vip = Number(fd.get('fareVip') ?? 0);
		if (eco > 0) fares.push({ seatClass: 'economy', priceIdr: eco });
		if (biz > 0) fares.push({ seatClass: 'business', priceIdr: biz });
		if (vip > 0) fares.push({ seatClass: 'executive', priceIdr: vip });

		try {
			await createSingleTrip(
				{
					routeId: String(fd.get('routeId') ?? ''),
					vehicleId: String(fd.get('vehicleId') ?? ''),
					departureDate: String(fd.get('departureDate') ?? ''),
					departureTime: String(fd.get('departureTime') ?? ''),
					durationMinutes: Number(fd.get('durationMinutes') ?? 180),
					fares
				},
				locals.user.id
			);
			return { created: true };
		} catch (err) {
			return actionError(err, locals.requestId);
		}
	},

	cancel: async ({ request, locals }) => {
		if (!locals.user) throw redirect(303, '/login');
		const fd = await request.formData();
		try {
			await cancelTripWithBookings(
				String(fd.get('tripId') ?? ''),
				String(fd.get('reason') ?? ''),
				locals.user.id
			);
			return { cancelled: true };
		} catch (err) {
			return actionError(err, locals.requestId);
		}
	}
};

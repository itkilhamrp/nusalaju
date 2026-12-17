// Copyright (C) 2026 Transport Reservation Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { getRepository } from '#lib/server/repositories/index.ts';

export const load: PageServerLoad = async ({ params, url }) => {
	const repo = getRepository();
	const [seatMap, settings] = await Promise.all([
		repo.getTripSeatMap(params.tripId),
		repo.getSettings()
	]);
	if (!seatMap) {
		throw error(404, { status: 404, code: 'NOT_FOUND', message: 'NOT_FOUND' });
	}
	return {
		trip: seatMap.trip,
		seats: seatMap.seats.map((s) => ({
			id: s.seat.id,
			seatLabel: s.seat.seatLabel,
			rowNumber: s.seat.rowNumber,
			columnNumber: s.seat.columnNumber,
			seatClass: s.seat.seatClass,
			displayState: s.displayState,
			priceIdr: s.priceIdr
		})),
		maxSeatsPerBooking: settings.max_seats_per_booking,
		requestedPassengers: Math.max(
			1,
			Math.min(
				settings.max_seats_per_booking,
				Number.parseInt(url.searchParams.get('passengers') ?? '1', 10) || 1
			)
		)
	};
};

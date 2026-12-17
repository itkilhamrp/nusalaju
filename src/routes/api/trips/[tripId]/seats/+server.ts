// Copyright (C) 2026 Transport Reservation Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { RequestHandler } from './$types';
import { getRepository } from '#lib/server/repositories/index.ts';

export const GET: RequestHandler = async ({ params }) => {
	const data = await getRepository().getTripSeatMap(params.tripId);
	if (!data) {
		return new Response(JSON.stringify({ code: 'NOT_FOUND' }), {
			status: 404,
			headers: { 'content-type': 'application/json' }
		});
	}
	return new Response(
		JSON.stringify({
			tripId: data.trip.id,
			status: data.trip.status,
			seats: data.seats.map((s) => ({
				id: s.seat.id,
				seatLabel: s.seat.seatLabel,
				rowNumber: s.seat.rowNumber,
				columnNumber: s.seat.columnNumber,
				seatClass: s.seat.seatClass,
				isActive: s.seat.isActive,
				displayState: s.displayState,
				priceIdr: s.priceIdr
			}))
		}),
		{
			status: 200,
			headers: {
				'content-type': 'application/json',
				'cache-control': 'no-store'
			}
		}
	);
};

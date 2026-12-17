// Copyright (C) 2026 Transport Reservation Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { getRepository } from '#lib/server/repositories/index.ts';
import { createCounterBookingService } from '#lib/server/services/booking.service.ts';
import { getBusinessSettings } from '#lib/server/services/settings.service.ts';
import { actionError } from '#lib/server/http.ts';

export const load: PageServerLoad = async ({ url }) => {
	const repo = getRepository();
	const selectedTripId = url.searchParams.get('tripId') ?? '';

	const [tripsPage, settings] = await Promise.all([
		repo.listTripsAdmin({ status: 'scheduled', page: 1, pageSize: 50 }),
		getBusinessSettings()
	]);

	const nowMs = Date.now();
	const upcomingTrips = tripsPage.items.filter(
		(trip) => new Date(trip.departureAt).getTime() > nowMs
	);

	const seatMapData = selectedTripId ? await repo.getTripSeatMap(selectedTripId) : null;

	return {
		upcomingTrips,
		selectedTripId,
		seatMapData,
		maxSeatsPerBooking: settings.max_seats_per_booking
	};
};

export const actions: Actions = {
	default: async ({ request, locals }) => {
		if (!locals.user) throw redirect(303, '/login');
		const fd = await request.formData();
		const tripId = String(fd.get('tripId') ?? '').trim();
		const contactName = String(fd.get('contactName') ?? '').trim();
		const contactPhone = String(fd.get('contactPhone') ?? '').trim();
		const contactEmail = String(fd.get('contactEmail') ?? '').trim() || null;
		const cashConfirmed = fd.get('cashReceived') === 'on' || fd.get('cashReceived') === 'true';
		const rawTendered = String(fd.get('cashTenderedIdr') ?? '').trim();
		const seatsJson = String(fd.get('seatsJson') ?? '[]');

		let seats: Array<{ vehicleSeatId: string; passengerName: string }> = [];
		try {
			seats = JSON.parse(seatsJson);
		} catch {
			return fail(400, { errorCode: 'VALIDATION_FAILED' as const, details: null });
		}

		if (!cashConfirmed) {
			return fail(400, {
				errorCode: 'VALIDATION_FAILED' as const,
				details: { field: 'cashReceived' }
			});
		}

		if (rawTendered !== '') {
			const parsedTendered = Number.parseInt(rawTendered, 10);
			if (!Number.isFinite(parsedTendered) || parsedTendered <= 0) {
				return fail(400, {
					errorCode: 'VALIDATION_FAILED' as const,
					details: { issues: [{ path: ['cashTenderedIdr'], message: 'Invalid cash amount' }] }
				});
			}
			const seatMap = await getRepository().getTripSeatMap(tripId);
			if (seatMap) {
				const seatIds = new Set(seats.map((s) => s.vehicleSeatId));
				const expectedTotal = seatMap.seats
					.filter((s) => seatIds.has(s.seat.id))
					.reduce((sum, s) => sum + s.priceIdr, 0);
				if (expectedTotal > 0 && parsedTendered < expectedTotal) {
					return fail(400, {
						errorCode: 'VALIDATION_FAILED' as const,
						details: { issues: [{ path: ['cashTenderedIdr'], message: 'Insufficient cash tendered' }] }
					});
				}
			}
		}

		try {
			const booking = await createCounterBookingService(
				{
					tripId,
					contactName,
					contactPhone,
					contactEmail,
					cashReceived: true,
					seats
				},
				locals.user.id
			);
			throw redirect(303, `/bookings/${booking.bookingCode}/ticket`);
		} catch (err) {
			if (err && typeof err === 'object' && 'status' in err && 'location' in err) {
				throw err;
			}
			return actionError(err, locals.requestId);
		}
	}
};

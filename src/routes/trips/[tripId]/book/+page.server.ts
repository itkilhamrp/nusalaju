// Copyright (C) 2026 Transport Reservation Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { randomUUID } from 'node:crypto';
import { error, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { requireRole } from '#lib/server/auth/guards.ts';
import { actionError } from '#lib/server/http.ts';
import { getRepository } from '#lib/server/repositories/index.ts';
import { createOnlineBookingService } from '#lib/server/services/booking.service.ts';
import { getBusinessSettings } from '#lib/server/services/settings.service.ts';

export const load: PageServerLoad = async ({ params, url, locals }) => {
	if (!locals.user) {
		throw redirect(
			303,
			`/login?redirectTo=${encodeURIComponent(`${url.pathname}${url.search}`)}`
		);
	}
	if (locals.user.role === 'staff' || locals.user.role === 'admin') {
		throw redirect(303, `/staff/counter?tripId=${encodeURIComponent(params.tripId)}`);
	}
	requireRole(locals.user, ['customer']);

	const seatIds = (url.searchParams.get('seats') ?? '')
		.split(',')
		.map((s) => s.trim())
		.filter(Boolean);
	if (seatIds.length === 0) {
		throw redirect(303, `/trips/${params.tripId}`);
	}

	const [seatMap, settings] = await Promise.all([
		getRepository().getTripSeatMap(params.tripId),
		getBusinessSettings()
	]);
	if (!seatMap) throw error(404, { status: 404, code: 'NOT_FOUND', message: 'NOT_FOUND' });

	const selectedSeats = seatMap.seats
		.filter((s) => seatIds.includes(s.seat.id))
		.map((s) => ({
			id: s.seat.id,
			seatLabel: s.seat.seatLabel,
			seatClass: s.seat.seatClass,
			priceIdr: s.priceIdr,
			displayState: s.displayState
		}));

	if (selectedSeats.length === 0) {
		throw redirect(303, `/trips/${params.tripId}`);
	}

	return {
		trip: seatMap.trip,
		selectedSeats,
		totalAmountIdr: selectedSeats.reduce((sum, s) => sum + s.priceIdr, 0),
		holdMinutes: settings.hold_minutes_bank_transfer,
		refundPercent: settings.refund_percent,
		cancelDeadlineHours: settings.cancellation_cutoff_hours,
		idempotencyKey: randomUUID()
	};
};

export const actions: Actions = {
	default: async ({ request, params, locals }) => {
		try {
			const user = requireRole(locals.user, ['customer']);
			const form = await request.formData();
			const seatIds = form.getAll('seatId').map((v) => String(v));
			const seats = seatIds.map((id) => ({
				vehicleSeatId: id,
				passengerName: String(form.get(`passenger_${id}`) ?? '')
			}));

			const booking = await createOnlineBookingService(
				{
					tripId: params.tripId,
					contactName: String(form.get('contactName') ?? ''),
					contactPhone: String(form.get('contactPhone') ?? ''),
					contactEmail: String(form.get('contactEmail') ?? ''),
					idempotencyKey: String(form.get('idempotencyKey') ?? ''),
					seats
				},
				user.id
			);

			throw redirect(303, `/bookings/${booking.bookingCode}`);
		} catch (err) {
			if (err && typeof err === 'object' && 'status' in err && 'location' in err) throw err;
			return actionError(err, locals.requestId);
		}
	}
};

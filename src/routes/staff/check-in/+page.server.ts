// Copyright (C) 2026 Transport Reservation Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { normalizeLookupCode } from '#lib/domain/codes.ts';
import { formatZonedDate, getZonedDayRangeUtc } from '#lib/domain/time.ts';
import { getRepository } from '#lib/server/repositories/index.ts';
import {
	lookupBookingForCheckIn,
	performCheckInService
} from '#lib/server/services/checkin.service.ts';
import { actionError } from '#lib/server/http.ts';
import { enforceRateLimit } from '#lib/server/security/rate-limit.ts';

export const load: PageServerLoad = async ({ url, locals }) => {
	const repo = getRepository();
	const todayStr = formatZonedDate(new Date(), locals.timeZone);
	const { start, end } = getZonedDayRangeUtc(todayStr, locals.timeZone);
	const todayTrips = await repo.listTodayTrips(start, end);

	const rawParam = (url.searchParams.get('code') ?? '').trim();
	const prefilledCode = rawParam ? normalizeLookupCode(rawParam) : '';
	let initialBookingLookup = null;

	// Read-only GET lookup when navigated from /staff/bookings or /staff/verifications
	if (prefilledCode.length === 8 && !prefilledCode.startsWith('TKT')) {
		initialBookingLookup = await lookupBookingForCheckIn(prefilledCode);
	}

	return {
		prefilledCode,
		initialBookingLookup,
		todayTrips
	};
};

export const actions: Actions = {
	default: async ({ request, locals, setHeaders }) => {
		if (!locals.user) throw redirect(303, '/login');
		try {
			enforceRateLimit(`checkin:${locals.user.id}`, 60, 60_000, setHeaders);
		} catch (err) {
			return actionError(err, locals.requestId);
		}

		const fd = await request.formData();
		const rawCode = String(fd.get('ticketCode') ?? '');
		const normalized = normalizeLookupCode(rawCode);

		if (normalized.length < 6 || normalized.length > 20) {
			return fail(400, { errorCode: 'VALIDATION_FAILED' as const, details: null });
		}

		// If staff enters an 8-character Booking Code, look up the booking first
		if (normalized.length === 8 && !normalized.startsWith('TKT')) {
			const booking = await lookupBookingForCheckIn(normalized);
			if (booking) {
				const unboarded = booking.seats.filter((s) => !s.checkedInAt && s.ticketCode);
				if (booking.status === 'confirmed' && unboarded.length === 1 && unboarded[0].ticketCode) {
					try {
						const result = await performCheckInService(unboarded[0].ticketCode, locals.user.id);
						return { checkIn: result, bookingLookup: null };
					} catch (err) {
						return actionError(err, locals.requestId);
					}
				}
				return { checkIn: null, bookingLookup: booking };
			}
		}

		try {
			const result = await performCheckInService(rawCode, locals.user.id);
			return { checkIn: result, bookingLookup: null };
		} catch (err) {
			return actionError(err, locals.requestId);
		}
	}
};

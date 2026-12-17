// Copyright (C) 2026 Transport Reservation Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { error, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { getRepository } from '#lib/server/repositories/index.ts';
import {
	cancelBookingByStaffService,
	markRefundPaidService
} from '#lib/server/services/booking.service.ts';
import { actionError } from '#lib/server/http.ts';

export const load: PageServerLoad = async ({ params }) => {
	const repo = getRepository();
	const booking = await repo.getBookingByCode(params.bookingCode);
	if (!booking) {
		throw error(404, 'BOOKING_NOT_FOUND');
	}
	return { booking };
};

export const actions: Actions = {
	cancel: async ({ request, params, locals }) => {
		if (!locals.user) throw redirect(303, '/login');
		const repo = getRepository();
		const booking = await repo.getBookingByCode(params.bookingCode);
		if (!booking) return actionError(new Error('BOOKING_NOT_FOUND'), locals.requestId);

		const fd = await request.formData();
		try {
			await cancelBookingByStaffService(
				booking.id,
				locals.user.id,
				String(fd.get('reason') ?? ''),
				String(fd.get('refundChoice') ?? 'policy') as 'full' | 'policy' | 'none'
			);
			return { cancelled: true };
		} catch (err) {
			return actionError(err, locals.requestId);
		}
	},

	markRefundPaid: async ({ request, params, locals }) => {
		if (!locals.user) throw redirect(303, '/login');
		const repo = getRepository();
		const booking = await repo.getBookingByCode(params.bookingCode);
		if (!booking) return actionError(new Error('BOOKING_NOT_FOUND'), locals.requestId);

		const fd = await request.formData();
		try {
			await markRefundPaidService(booking.id, locals.user.id, String(fd.get('refundNote') ?? ''));
			return { refundPaid: true };
		} catch (err) {
			return actionError(err, locals.requestId);
		}
	}
};

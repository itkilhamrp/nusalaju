// Copyright (C) 2026 Transport Reservation Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { error, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { getRepository } from '#lib/server/repositories/index.ts';
import { getBusinessSettings, isBankConfigured } from '#lib/server/services/settings.service.ts';
import { uploadProofService } from '#lib/server/services/payment.service.ts';
import { cancelBookingByCustomerService } from '#lib/server/services/booking.service.ts';
import { calculatePolicyRefund, isWithinCustomerCancellationCutoff } from '#lib/domain/refund.ts';
import { actionError } from '#lib/server/http.ts';

export const load: PageServerLoad = async ({ params, locals }) => {
	if (!locals.user) {
		throw redirect(303, `/login?redirectTo=${encodeURIComponent(`/bookings/${params.bookingCode}`)}`);
	}
	const repo = getRepository();
	const booking = await repo.getBookingByCode(params.bookingCode);
	if (!booking) {
		throw error(404, 'BOOKING_NOT_FOUND');
	}
	const isOwner = booking.userId === locals.user.id;
	const isStaffOrAdmin = locals.user.role === 'staff' || locals.user.role === 'admin';
	if (!isOwner && !isStaffOrAdmin) {
		throw error(403, 'FORBIDDEN');
	}

	const now = new Date();
	const settings = await getBusinessSettings();
	const eligible = isWithinCustomerCancellationCutoff(
		now,
		booking.trip.departureAt,
		settings.cancellation_cutoff_hours
	);
	const policyRefund = calculatePolicyRefund(booking.totalAmountIdr, settings.refund_percent);
	const refundPreview = {
		eligible,
		refundAmountIdr: eligible ? policyRefund.refundAmountIdr : 0
	};

	return {
		booking,
		settings,
		bankConfigured: isBankConfigured(settings),
		refundPreview,
		isOwner,
		serverNow: now.getTime()
	};
};

export const actions: Actions = {
	uploadProof: async ({ request, params, locals }) => {
		if (!locals.user) {
			throw redirect(303, '/login');
		}
		const repo = getRepository();
		const booking = await repo.getBookingByCode(params.bookingCode);
		if (!booking) {
			return actionError(new Error('BOOKING_NOT_FOUND'), locals.requestId);
		}
		const fd = await request.formData();
		const file = fd.get('proof');
		if (!(file instanceof File) || file.size === 0) {
			return { errorCode: 'VALIDATION_FAILED' as const, details: null };
		}
		try {
			await uploadProofService(booking.id, file, locals.user.id);
			return { uploaded: true };
		} catch (err) {
			return actionError(err, locals.requestId);
		}
	},

	cancel: async ({ params, locals }) => {
		if (!locals.user) {
			throw redirect(303, '/login');
		}
		const repo = getRepository();
		const booking = await repo.getBookingByCode(params.bookingCode);
		if (!booking) {
			return actionError(new Error('BOOKING_NOT_FOUND'), locals.requestId);
		}
		try {
			await cancelBookingByCustomerService(booking.id, locals.user.id);
			return { cancelled: true };
		} catch (err) {
			return actionError(err, locals.requestId);
		}
	}
};

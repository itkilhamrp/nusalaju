// Copyright (C) 2026 Transport Reservation Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { error, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { getRepository } from '#lib/server/repositories/index.ts';
import { rejectPaymentService, verifyPaymentService } from '#lib/server/services/payment.service.ts';
import { actionError } from '#lib/server/http.ts';

export const load: PageServerLoad = async ({ params }) => {
	const repo = getRepository();
	const found = await repo.getPaymentById(params.paymentId);
	if (!found) {
		throw error(404, 'PAYMENT_NOT_FOUND');
	}
	return {
		payment: found.payment,
		booking: found.booking
	};
};

export const actions: Actions = {
	verify: async ({ request, params, locals }) => {
		if (!locals.user) throw redirect(303, '/login');
		const fd = await request.formData();
		const confirmed = fd.get('confirmReceived') === 'on';
		try {
			await verifyPaymentService(params.paymentId, locals.user.id, confirmed);
			throw redirect(303, '/staff/verifications');
		} catch (err) {
			if (err && typeof err === 'object' && 'status' in err && 'location' in err) {
				throw err;
			}
			return actionError(err, locals.requestId);
		}
	},

	reject: async ({ request, params, locals }) => {
		if (!locals.user) throw redirect(303, '/login');
		const fd = await request.formData();
		const reason = String(fd.get('reason') ?? '');
		try {
			await rejectPaymentService(params.paymentId, locals.user.id, reason);
			throw redirect(303, '/staff/verifications');
		} catch (err) {
			if (err && typeof err === 'object' && 'status' in err && 'location' in err) {
				throw err;
			}
			return actionError(err, locals.requestId);
		}
	}
};

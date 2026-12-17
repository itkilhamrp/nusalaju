// Copyright (C) 2026 Transport Reservation Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { error, fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { isAppError } from '#lib/server/errors.ts';
import { checkRateLimit } from '#lib/server/security/rate-limit.ts';
import { getRepository } from '#lib/server/repositories/index.ts';
import {
	closeSupportTicketService,
	getAuthorizedSupportTicketService,
	getSupportAutomationConfig,
	rateSupportTicketService,
	reopenSupportTicketService,
	replySupportTicketService,
	updateSupportTicketStatusService
} from '#lib/server/services/support.service.ts';

export const load: PageServerLoad = async ({ locals, params }) => {
	if (!locals.user) {
		throw redirect(303, `/login?redirectTo=${encodeURIComponent(`/support/${params.ticketCode}`)}`);
	}
	try {
		const ticket = await getAuthorizedSupportTicketService(params.ticketCode, locals.user);
		const repo = getRepository();
		const linkedBooking = ticket.bookingCode ? await repo.getBookingByCode(ticket.bookingCode) : null;
		return {
			ticket,
			automationConfig: getSupportAutomationConfig(),
			linkedBooking: linkedBooking
				? {
						bookingCode: linkedBooking.bookingCode,
						status: linkedBooking.status,
						originCity: linkedBooking.trip.originStation.city,
						destinationCity: linkedBooking.trip.destinationStation.city,
						departureAt: linkedBooking.trip.departureAt
					}
				: null
		};
	} catch (err) {
		if (isAppError(err)) {
			throw error(err.httpStatus, err.code);
		}
		throw err;
	}
};

export const actions: Actions = {
	reply: async ({ request, locals, params, getClientAddress }) => {
		if (!locals.user) {
			throw redirect(303, `/login?redirectTo=${encodeURIComponent(`/support/${params.ticketCode}`)}`);
		}
		const rl = checkRateLimit(`support:reply:${locals.user.id}:${getClientAddress()}`, 25, 60_000);
		if (!rl.allowed) {
			return fail(429, { errorCode: 'RATE_LIMITED' });
		}
		const form = await request.formData();
		const body = String(form.get('body') ?? '');
		try {
			await replySupportTicketService(params.ticketCode, locals.user, body);
			return { replied: true };
		} catch (err) {
			if (isAppError(err)) {
				return fail(err.httpStatus, { errorCode: err.code });
			}
			throw err;
		}
	},

	reopen: async ({ locals, params }) => {
		if (!locals.user) {
			throw redirect(303, `/login?redirectTo=${encodeURIComponent(`/support/${params.ticketCode}`)}`);
		}
		try {
			await reopenSupportTicketService(params.ticketCode, locals.user);
			return { reopened: true };
		} catch (err) {
			if (isAppError(err)) {
				return fail(err.httpStatus, { errorCode: err.code });
			}
			throw err;
		}
	},

	close: async ({ request, locals, params }) => {
		if (!locals.user) {
			throw redirect(303, `/login?redirectTo=${encodeURIComponent(`/support/${params.ticketCode}`)}`);
		}
		const form = await request.formData();
		const reason = String(form.get('reason') ?? '');
		try {
			await closeSupportTicketService(params.ticketCode, locals.user, reason);
			return { closed: true };
		} catch (err) {
			if (isAppError(err)) {
				return fail(err.httpStatus, { errorCode: err.code });
			}
			throw err;
		}
	},

	rate: async ({ request, locals, params }) => {
		if (!locals.user) {
			throw redirect(303, `/login?redirectTo=${encodeURIComponent(`/support/${params.ticketCode}`)}`);
		}
		const form = await request.formData();
		const rating = form.get('rating');
		const comment = String(form.get('comment') ?? '');
		try {
			await rateSupportTicketService(params.ticketCode, locals.user, { rating, comment });
			return { rated: true };
		} catch (err) {
			if (isAppError(err)) {
				return fail(err.httpStatus, { errorCode: err.code });
			}
			throw err;
		}
	},

	status: async ({ request, locals, params }) => {
		if (!locals.user) {
			throw redirect(303, `/login?redirectTo=${encodeURIComponent(`/support/${params.ticketCode}`)}`);
		}
		const form = await request.formData();
		const status = String(form.get('status') ?? '');
		try {
			await updateSupportTicketStatusService(params.ticketCode, locals.user, status);
			return { statusUpdated: true };
		} catch (err) {
			if (isAppError(err)) {
				return fail(err.httpStatus, { errorCode: err.code });
			}
			throw err;
		}
	}
};

// Copyright (C) 2026 Transport Reservation Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { error, fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { isAppError } from '#lib/server/errors.ts';
import { checkRateLimit } from '#lib/server/security/rate-limit.ts';
import { getRepository } from '#lib/server/repositories/index.ts';
import {
	approveTakeoverService,
	cancelTakeoverService,
	claimSupportTicketService,
	closeSupportTicketService,
	forceTakeoverService,
	getAuthorizedSupportTicketService,
	getSupportAutomationConfig,
	rejectTakeoverService,
	releaseSupportTicketService,
	replySupportTicketService,
	requestTakeoverService,
	resolveSupportTicketService,
	updateSupportTicketStatusService
} from '#lib/server/services/support.service.ts';

export const load: PageServerLoad = async ({ locals, params }) => {
	if (!locals.user) {
		throw redirect(
			303,
			`/login?redirectTo=${encodeURIComponent(`/staff/support/${params.ticketCode}`)}`
		);
	}
	if (locals.user.role !== 'staff' && locals.user.role !== 'admin') {
		throw error(403, 'FORBIDDEN');
	}

	try {
		const ticket = await getAuthorizedSupportTicketService(params.ticketCode, locals.user);
		const repo = getRepository();
		const [linkedBooking, pendingVerifications] = await Promise.all([
			ticket.bookingCode ? repo.getBookingByCode(ticket.bookingCode) : Promise.resolve(null),
			repo.listPendingVerifications().then((r) => r.length)
		]);
		return {
			ticket,
			automationConfig: getSupportAutomationConfig(),
			pendingVerifications,
			linkedBooking: linkedBooking
				? {
						bookingCode: linkedBooking.bookingCode,
						status: linkedBooking.status,
						totalAmountIdr: linkedBooking.totalAmountIdr,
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
		if (!locals.user) throw redirect(303, '/login');
		if (locals.user.role !== 'staff' && locals.user.role !== 'admin') {
			return fail(403, { errorCode: 'FORBIDDEN' });
		}
		const rl = checkRateLimit(`support:staff-reply:${locals.user.id}:${getClientAddress()}`, 40, 60_000);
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

	claim: async ({ locals, params }) => {
		if (!locals.user) throw redirect(303, '/login');
		if (locals.user.role !== 'staff' && locals.user.role !== 'admin') {
			return fail(403, { errorCode: 'FORBIDDEN' });
		}
		try {
			await claimSupportTicketService(params.ticketCode, locals.user);
			return { claimed: true };
		} catch (err) {
			if (isAppError(err)) {
				return fail(err.httpStatus, { errorCode: err.code });
			}
			throw err;
		}
	},

	requestTakeover: async ({ request, locals, params }) => {
		if (!locals.user) throw redirect(303, '/login');
		if (locals.user.role !== 'staff' && locals.user.role !== 'admin') {
			return fail(403, { errorCode: 'FORBIDDEN' });
		}
		const form = await request.formData();
		const reason = String(form.get('reason') ?? '');
		try {
			await requestTakeoverService(params.ticketCode, locals.user, reason);
			return { takeoverRequested: true };
		} catch (err) {
			if (isAppError(err)) {
				return fail(err.httpStatus, { errorCode: err.code });
			}
			throw err;
		}
	},

	approveTakeover: async ({ locals, params }) => {
		if (!locals.user) throw redirect(303, '/login');
		if (locals.user.role !== 'staff' && locals.user.role !== 'admin') {
			return fail(403, { errorCode: 'FORBIDDEN' });
		}
		try {
			await approveTakeoverService(params.ticketCode, locals.user);
			return { takeoverApproved: true };
		} catch (err) {
			if (isAppError(err)) {
				return fail(err.httpStatus, { errorCode: err.code });
			}
			throw err;
		}
	},

	rejectTakeover: async ({ locals, params }) => {
		if (!locals.user) throw redirect(303, '/login');
		if (locals.user.role !== 'staff' && locals.user.role !== 'admin') {
			return fail(403, { errorCode: 'FORBIDDEN' });
		}
		try {
			await rejectTakeoverService(params.ticketCode, locals.user);
			return { takeoverRejected: true };
		} catch (err) {
			if (isAppError(err)) {
				return fail(err.httpStatus, { errorCode: err.code });
			}
			throw err;
		}
	},

	cancelTakeover: async ({ locals, params }) => {
		if (!locals.user) throw redirect(303, '/login');
		if (locals.user.role !== 'staff' && locals.user.role !== 'admin') {
			return fail(403, { errorCode: 'FORBIDDEN' });
		}
		try {
			await cancelTakeoverService(params.ticketCode, locals.user);
			return { takeoverCancelled: true };
		} catch (err) {
			if (isAppError(err)) {
				return fail(err.httpStatus, { errorCode: err.code });
			}
			throw err;
		}
	},

	forceTakeover: async ({ locals, params }) => {
		if (!locals.user) throw redirect(303, '/login');
		if (locals.user.role !== 'admin') {
			return fail(403, { errorCode: 'FORBIDDEN' });
		}
		try {
			await forceTakeoverService(params.ticketCode, locals.user);
			return { takeoverForced: true };
		} catch (err) {
			if (isAppError(err)) {
				return fail(err.httpStatus, { errorCode: err.code });
			}
			throw err;
		}
	},

	release: async ({ locals, params }) => {
		if (!locals.user) throw redirect(303, '/login');
		if (locals.user.role !== 'staff' && locals.user.role !== 'admin') {
			return fail(403, { errorCode: 'FORBIDDEN' });
		}
		try {
			await releaseSupportTicketService(params.ticketCode, locals.user);
			return { released: true };
		} catch (err) {
			if (isAppError(err)) {
				return fail(err.httpStatus, { errorCode: err.code });
			}
			throw err;
		}
	},

	resolve: async ({ locals, params }) => {
		if (!locals.user) throw redirect(303, '/login');
		if (locals.user.role !== 'staff' && locals.user.role !== 'admin') {
			return fail(403, { errorCode: 'FORBIDDEN' });
		}
		try {
			await resolveSupportTicketService(params.ticketCode, locals.user);
			return { resolved: true };
		} catch (err) {
			if (isAppError(err)) {
				return fail(err.httpStatus, { errorCode: err.code });
			}
			throw err;
		}
	},

	close: async ({ request, locals, params }) => {
		if (!locals.user) throw redirect(303, '/login');
		if (locals.user.role !== 'staff' && locals.user.role !== 'admin') {
			return fail(403, { errorCode: 'FORBIDDEN' });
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

	status: async ({ request, locals, params }) => {
		if (!locals.user) throw redirect(303, '/login');
		if (locals.user.role !== 'staff' && locals.user.role !== 'admin') {
			return fail(403, { errorCode: 'FORBIDDEN' });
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

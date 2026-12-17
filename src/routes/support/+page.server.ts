// Copyright (C) 2026 Transport Reservation Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import {
	VALID_SUPPORT_CATEGORIES,
	VALID_SUPPORT_STATUSES,
	type SupportCategory,
	type SupportTicketStatus
} from '#lib/domain/support.ts';
import { actionError, parsePageParam } from '#lib/server/http.ts';
import { getRepository } from '#lib/server/repositories/index.ts';
import { checkRateLimit } from '#lib/server/security/rate-limit.ts';
import { getBusinessSettings } from '#lib/server/services/settings.service.ts';
import {
	createSupportTicketService,
	findActiveSupportTicketForUserService,
	getSupportAutomationConfig
} from '#lib/server/services/support.service.ts';

export const load: PageServerLoad = async ({ locals, url }) => {
	const repo = getRepository();
	const settings = await getBusinessSettings();
	const automationConfig = getSupportAutomationConfig();

	const rawStatus = (url.searchParams.get('status') ?? '').trim();
	const statusFilter = VALID_SUPPORT_STATUSES.has(rawStatus as SupportTicketStatus)
		? (rawStatus as SupportTicketStatus)
		: undefined;
	const prefillBooking = (url.searchParams.get('booking') ?? '').trim().toUpperCase().slice(0, 16);
	const rawCat = (url.searchParams.get('category') ?? '').trim();
	const prefillCategory: SupportCategory = VALID_SUPPORT_CATEGORIES.has(rawCat as SupportCategory)
		? (rawCat as SupportCategory)
		: prefillBooking
			? 'payment'
			: 'other';

	const page = parsePageParam(url);

	if (!locals.user) {
		return {
			settings,
			automationConfig,
			activeTicket: null,
			tickets: null,
			recentBookings: [],
			statusFilter: statusFilter ?? '',
			prefillBooking,
			prefillCategory
		};
	}

	const activeTicket = await findActiveSupportTicketForUserService(locals.user.id);
	const [tickets, bookingsPage] = await Promise.all([
		repo.listUserSupportTickets(locals.user.id, statusFilter, page, 10),
		locals.user.role === 'customer'
			? repo.listUserBookings(locals.user.id, undefined, 1, 10)
			: Promise.resolve({ items: [], page: 1, pageSize: 10, total: 0, totalPages: 1 })
	]);

	return {
		settings,
		automationConfig,
		activeTicket,
		tickets,
		recentBookings: bookingsPage.items.map((b) => ({
			bookingCode: b.bookingCode,
			route: `${b.trip.originStation.city} → ${b.trip.destinationStation.city}`,
			status: b.status
		})),
		statusFilter: statusFilter ?? '',
		prefillBooking,
		prefillCategory
	};
};

export const actions: Actions = {
	create: async ({ request, locals, getClientAddress }) => {
		if (!locals.user) {
			throw redirect(303, '/login?redirectTo=%2Fsupport');
		}

		const rl = checkRateLimit(`support:create:${locals.user.id}:${getClientAddress()}`, 5, 15 * 60_000);
		if (!rl.allowed) {
			return fail(429, { errorCode: 'RATE_LIMITED' as const, details: null });
		}

		const fd = await request.formData();
		const category = String(fd.get('category') ?? 'other');
		const subject = String(fd.get('subject') ?? '').trim();
		const message = String(fd.get('message') ?? '').trim();
		const bookingCode = String(fd.get('bookingCode') ?? '').trim();
		const priority = String(fd.get('priority') ?? 'normal');

		try {
			const created = await createSupportTicketService(locals.user, {
				category,
				subject,
				message,
				bookingCode: bookingCode || undefined,
				priority
			});
			throw redirect(303, `/support/${created.ticketCode}`);
		} catch (err) {
			if (err && typeof err === 'object' && 'status' in err && 'location' in err) {
				throw err;
			}
			return actionError(err, locals.requestId);
		}
	}
};

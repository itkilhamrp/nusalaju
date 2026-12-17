// Copyright (C) 2026 Transport Reservation Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import type { BookingStatus } from '#lib/domain/types.ts';
import { getRepository } from '#lib/server/repositories/index.ts';
import { parsePageParam } from '#lib/server/http.ts';

const VALID_STATUSES: BookingStatus[] = [
	'pending_payment',
	'awaiting_verification',
	'confirmed',
	'cancelled',
	'expired'
];

export const load: PageServerLoad = async ({ locals, url }) => {
	if (!locals.user) {
		throw redirect(303, '/login?redirectTo=/bookings');
	}
	const statusParam = url.searchParams.get('status') ?? '';
	const status = VALID_STATUSES.includes(statusParam as BookingStatus)
		? (statusParam as BookingStatus)
		: undefined;
	const page = parsePageParam(url);
	const query = (url.searchParams.get('q') ?? '').trim();

	const repo = getRepository();
	const rawResult = await repo.listUserBookings(locals.user.id, status, query ? 1 : page, query ? 100 : 15);
	const result = query
		? (() => {
				const needle = query.toLowerCase();
				const filtered = rawResult.items.filter(
					(b) =>
						b.bookingCode.toLowerCase().includes(needle) ||
						b.trip.originStation.city.toLowerCase().includes(needle) ||
						b.trip.originStation.code.toLowerCase().includes(needle) ||
						b.trip.destinationStation.city.toLowerCase().includes(needle) ||
						b.trip.destinationStation.code.toLowerCase().includes(needle)
				);
				return {
					items: filtered,
					page: 1,
					pageSize: filtered.length || 15,
					total: filtered.length,
					totalPages: 1
				};
			})()
		: rawResult;

	return {
		result,
		selectedStatus: status ?? '',
		query
	};
};

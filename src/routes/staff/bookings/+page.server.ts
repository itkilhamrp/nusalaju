// Copyright (C) 2026 Transport Reservation Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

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

export const load: PageServerLoad = async ({ url }) => {
	const query = url.searchParams.get('q')?.trim() || undefined;
	const statusRaw = url.searchParams.get('status') ?? '';
	const status = VALID_STATUSES.includes(statusRaw as BookingStatus)
		? (statusRaw as BookingStatus)
		: undefined;
	const page = parsePageParam(url);

	const repo = getRepository();
	const result = await repo.searchBookingsStaff({ query, status, page, pageSize: 20 });

	return {
		result,
		query: query ?? '',
		status: status ?? ''
	};
};

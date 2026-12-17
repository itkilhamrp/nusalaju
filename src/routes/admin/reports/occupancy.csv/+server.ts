// Copyright (C) 2026 Transport Reservation Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { exportOccupancyCsv } from '#lib/server/services/report.service.ts';
import { formatZonedDate } from '#lib/domain/time.ts';

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export const GET: RequestHandler = async ({ url, locals }) => {
	if (!locals.user || locals.user.role !== 'admin') {
		throw error(403, 'FORBIDDEN');
	}
	const today = formatZonedDate(new Date(), locals.timeZone);
	const start = url.searchParams.get('start') ?? today;
	const end = url.searchParams.get('end') ?? today;
	if (!ISO_DATE_RE.test(start) || !ISO_DATE_RE.test(end)) {
		throw error(400, 'VALIDATION_FAILED');
	}
	const csv = await exportOccupancyCsv(start, end);

	return new Response(csv, {
		status: 200,
		headers: {
			'content-type': 'text/csv; charset=utf-8',
			'content-disposition': `attachment; filename="occupancy-${start}-to-${end}.csv"`,
			'x-content-type-options': 'nosniff',
			'cache-control': 'no-store'
		}
	});
};

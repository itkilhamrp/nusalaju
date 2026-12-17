// Copyright (C) 2026 Transport Reservation Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { PageServerLoad } from './$types';
import { getReportsService } from '#lib/server/services/report.service.ts';
import { formatZonedDate } from '#lib/domain/time.ts';

export const load: PageServerLoad = async ({ url, locals }) => {
	const today = formatZonedDate(new Date(), locals.timeZone);
	const thirtyDaysAgo = formatZonedDate(
		new Date(Date.now() - 30 * 24 * 60 * 60 * 1000),
		locals.timeZone
	);
	const startDate = url.searchParams.get('start') ?? thirtyDaysAgo;
	const endDate = url.searchParams.get('end') ?? today;

	const report = await getReportsService(startDate, endDate);
	return {
		startDate,
		endDate,
		sales: report.sales,
		occupancy: report.occupancy
	};
};

// Copyright (C) 2026 Transport Reservation Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { PageServerLoad } from './$types';
import { getRepository } from '#lib/server/repositories/index.ts';
import { formatZonedDate, getZonedDayRangeUtc } from '#lib/domain/time.ts';

export const load: PageServerLoad = async ({ locals }) => {
	const repo = getRepository();
	const todayStr = formatZonedDate(new Date(), locals.timeZone);
	const { start, end } = getZonedDayRangeUtc(todayStr, locals.timeZone);

	const [pendingVerifications, todayTrips] = await Promise.all([
		repo.listPendingVerifications(),
		repo.listTodayTrips(start, end)
	]);

	return {
		pendingCount: pendingVerifications.length,
		todayTrips,
		todayStr
	};
};

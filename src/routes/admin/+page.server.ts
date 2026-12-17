// Copyright (C) 2026 Transport Reservation Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { PageServerLoad } from './$types';
import { getRepository } from '#lib/server/repositories/index.ts';
import { getBusinessSettings, isBankConfigured } from '#lib/server/services/settings.service.ts';
import { formatZonedDate, getZonedDayRangeUtc } from '#lib/domain/time.ts';

export const load: PageServerLoad = async ({ locals }) => {
	const repo = getRepository();
	const todayStr = formatZonedDate(new Date(), locals.timeZone);
	const { start, end } = getZonedDayRangeUtc(todayStr, locals.timeZone);

	const [settings, stations, routes, vehicles, pendingVerifications, todayTrips, recentLogs] =
		await Promise.all([
			getBusinessSettings(),
			repo.listStations(),
			repo.listRoutes(),
			repo.listVehicles(),
			repo.listPendingVerifications(),
			repo.listTodayTrips(start, end),
			repo.listAuditLogs({ page: 1, pageSize: 5 })
		]);

	return {
		bankConfigured: isBankConfigured(settings),
		counts: {
			stations: stations.length,
			routes: routes.length,
			vehicles: vehicles.length,
			pendingVerifications: pendingVerifications.length,
			todayTrips: todayTrips.length
		},
		todayTrips: todayTrips.slice(0, 6),
		recentAuditLogs: recentLogs.items
	};
};

// Copyright (C) 2026 Transport Reservation Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { getEnv } from '#lib/server/config/env.ts';
import { actionError } from '#lib/server/http.ts';
import { getActiveSupportSubscriberCount } from '#lib/server/realtime/support-hub.ts';
import { getRepository } from '#lib/server/repositories/index.ts';
import { getDatabaseDiagnostics } from '#lib/server/services/super-admin-db.service.ts';
import { runSweeperOnce } from '#lib/server/services/sweeper.service.ts';
import { getRuntimeTelemetrySnapshot } from '#lib/server/telemetry/traffic.service.ts';

export const load: PageServerLoad = async () => {
	const env = getEnv();
	const repo = getRepository();
	const [dbDiag, activeSessions, recentAudit] = await Promise.all([
		getDatabaseDiagnostics(),
		repo.listActiveSessions(200),
		repo.listAuditLogs({ page: 1, pageSize: 8 })
	]);
	const telemetry = getRuntimeTelemetrySnapshot();

	return {
		appVersion: env.APP_VERSION,
		nodeEnv: env.NODE_ENV,
		timezone: env.APP_TIMEZONE,
		telemetry,
		dbDiag,
		activeSessionCount: activeSessions.length,
		activeSupportSse: getActiveSupportSubscriberCount(),
		recentAudit: recentAudit.items
	};
};

export const actions: Actions = {
	runSweeper: async ({ locals }) => {
		if (!locals.user || locals.user.role !== 'super_admin') {
			throw redirect(303, '/login');
		}
		try {
			const sweptCount = await runSweeperOnce();
			await getRepository().writeAuditLog({
				actorUserId: locals.user.id,
				action: 'super_admin.sweeper_run',
				entityType: 'system_sweeper',
				entityId: 'manual',
				metadata: { sweptCount }
			});
			return { sweptCount, sweptAt: new Date().toISOString() };
		} catch (err) {
			return actionError(err, locals.requestId);
		}
	}
};

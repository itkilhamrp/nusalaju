// Copyright (C) 2026 Transport Reservation Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { getActiveSupportSubscriberCount } from '#lib/server/realtime/support-hub.ts';
import { getRepository } from '#lib/server/repositories/index.ts';
import {
	getRuntimeTelemetrySnapshot,
	resetTelemetryForTest
} from '#lib/server/telemetry/traffic.service.ts';

export const load: PageServerLoad = async () => {
	return {
		initialTelemetry: getRuntimeTelemetrySnapshot(),
		initialActiveSse: getActiveSupportSubscriberCount()
	};
};

export const actions: Actions = {
	resetTelemetry: async ({ locals }) => {
		if (!locals.user || locals.user.role !== 'super_admin') {
			throw redirect(303, '/login');
		}
		resetTelemetryForTest();
		await getRepository().writeAuditLog({
			actorUserId: locals.user.id,
			action: 'super_admin.telemetry_reset',
			entityType: 'telemetry',
			entityId: 'http_ring_buffer',
			metadata: {}
		});
		return { telemetryReset: true };
	}
};

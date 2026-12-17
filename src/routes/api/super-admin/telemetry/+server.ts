// Copyright (C) 2026 Transport Reservation Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getActiveSupportSubscriberCount } from '#lib/server/realtime/support-hub.ts';
import { getRuntimeTelemetrySnapshot } from '#lib/server/telemetry/traffic.service.ts';

export const GET: RequestHandler = async ({ locals }) => {
	if (!locals.user) {
		return json({ errorCode: 'UNAUTHORIZED' }, { status: 401 });
	}
	if (locals.user.role !== 'super_admin') {
		return json({ errorCode: 'FORBIDDEN' }, { status: 403 });
	}

	const telemetry = getRuntimeTelemetrySnapshot();
	return json(
		{
			telemetry,
			activeSupportSse: getActiveSupportSubscriberCount(),
			generatedAt: new Date().toISOString()
		},
		{
			headers: {
				'cache-control': 'no-store'
			}
		}
	);
};

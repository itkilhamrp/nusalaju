// Copyright (C) 2026 Transport Reservation Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { RequestHandler } from './$types';
import { checkClusterHealth } from '#lib/server/db/client.ts';

export const GET: RequestHandler = async ({ locals }) => {
	const health = await checkClusterHealth();
	const isAdmin = locals.user?.role === 'admin';
	const payload = isAdmin
		? {
				ok: health.ok,
				mode: health.mode,
				rwNodeIp: health.rwNodeIp,
				rwIsReplica: health.rwIsReplica,
				roNodeIp: health.roNodeIp,
				roIsReplica: health.roIsReplica,
				latencyMs: health.latencyMs,
				version: health.version,
				timestamp: health.timestamp
			}
		: {
				ok: health.ok,
				mode: health.mode,
				latencyMs: health.latencyMs,
				version: health.version,
				timestamp: health.timestamp
			};
	return new Response(JSON.stringify(payload), {
		status: health.ok ? 200 : 503,
		headers: {
			'content-type': 'application/json',
			'cache-control': 'no-store'
		}
	});
};

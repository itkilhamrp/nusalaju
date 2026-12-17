// Copyright (C) 2026 Nusalaju Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { RequestHandler } from './$types';
import { checkClusterHealth } from '#lib/server/db/client.ts';

export const GET: RequestHandler = async ({ locals }) => {
	const health = await checkClusterHealth();
	const isPrivileged = locals.user?.role === 'admin' || locals.user?.role === 'super_admin';
	const payload = isPrivileged
		? {
				ok: health.ok,
				schemaReady: health.schemaReady,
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
				schemaReady: health.schemaReady,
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

// Copyright (C) 2026 Nusalaju Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { getEnv } from '#lib/server/config/env.ts';
import { isHttpsClientRequest } from '#lib/server/security/csrf.ts';
import { AppError } from '#lib/server/errors.ts';
import { actionError } from '#lib/server/http.ts';
import { getRepository } from '#lib/server/repositories/index.ts';
import {
	clearAllRateLimitBuckets,
	clearRateLimitBucket,
	getRateLimitSnapshot
} from '#lib/server/security/rate-limit.ts';
import {
	getMaintenanceState,
	setMaintenanceState
} from '#lib/server/services/system-runtime.service.ts';

export const load: PageServerLoad = async ({ request }) => {
	const env = getEnv();
	return {
		maintenance: getMaintenanceState(),
		rateLimit: getRateLimitSnapshot(),
		securityPolicy: {
			httpsOrigin: isHttpsClientRequest(request),
			nodeEnv: env.NODE_ENV,
			cookiePolicy: 'HttpOnly; SameSite=Lax',
			headers: [
				{ name: 'Content-Security-Policy', value: "default-src 'self'; object-src 'none'; frame-ancestors 'none'" },
				{ name: 'X-Frame-Options', value: 'DENY' },
				{ name: 'X-Content-Type-Options', value: 'nosniff' },
				{ name: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
				{ name: 'Referrer-Policy', value: 'same-origin' },
				{ name: 'Permissions-Policy', value: 'camera=(self), microphone=(), geolocation=(), payment=()' }
			]
		}
	};
};

export const actions: Actions = {
	toggleMaintenance: async ({ request, locals }) => {
		if (!locals.user || locals.user.role !== 'super_admin') {
			throw redirect(303, '/login');
		}
		const fd = await request.formData();
		const enabled = fd.get('enabled') === 'true';
		const messageId = String(fd.get('messageId') ?? '');
		const messageEn = String(fd.get('messageEn') ?? '');
		try {
			const updated = setMaintenanceState({
				enabled,
				messageId,
				messageEn,
				updatedByEmail: locals.user.email
			});
			await getRepository().writeAuditLog({
				actorUserId: locals.user.id,
				action: 'super_admin.maintenance_toggled',
				entityType: 'system_runtime',
				entityId: 'maintenance_mode',
				metadata: { enabled: updated.enabled }
			});
			return { maintenanceUpdated: true, enabled: updated.enabled };
		} catch (err) {
			return actionError(err, locals.requestId);
		}
	},

	clearBucket: async ({ request, locals }) => {
		if (!locals.user || locals.user.role !== 'super_admin') {
			throw redirect(303, '/login');
		}
		const fd = await request.formData();
		const key = String(fd.get('key') ?? '').trim();
		try {
			if (!key) throw new AppError('VALIDATION_FAILED', 400);
			const removed = clearRateLimitBucket(key);
			await getRepository().writeAuditLog({
				actorUserId: locals.user.id,
				action: 'super_admin.ratelimit_cleared',
				entityType: 'rate_limit',
				entityId: key.slice(0, 80),
				metadata: { removed }
			});
			return { bucketCleared: true };
		} catch (err) {
			return actionError(err, locals.requestId);
		}
	},

	clearAllBuckets: async ({ locals }) => {
		if (!locals.user || locals.user.role !== 'super_admin') {
			throw redirect(303, '/login');
		}
		try {
			const clearedCount = clearAllRateLimitBuckets();
			await getRepository().writeAuditLog({
				actorUserId: locals.user.id,
				action: 'super_admin.ratelimit_cleared',
				entityType: 'rate_limit',
				entityId: 'all',
				metadata: { clearedCount }
			});
			return { allBucketsCleared: true, clearedCount };
		} catch (err) {
			return actionError(err, locals.requestId);
		}
	}
};

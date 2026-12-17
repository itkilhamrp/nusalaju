// Copyright (C) 2026 Transport Reservation Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { fail } from '@sveltejs/kit';
import { isAppError } from './errors.ts';
import { logger } from './logger.ts';

export function actionError(err: unknown, requestId: string) {
	if (isAppError(err)) {
		return fail(err.httpStatus, {
			errorCode: err.code,
			details: err.details ?? null
		});
	}
	logger.error('Action failed with unexpected error', { requestId, error: err });
	return fail(500, {
		errorCode: 'INTERNAL' as const,
		details: null
	});
}

export function parsePageParam(url: URL): number {
	const raw = Number(url.searchParams.get('page') ?? '1');
	if (!Number.isInteger(raw) || raw < 1) return 1;
	return raw;
}

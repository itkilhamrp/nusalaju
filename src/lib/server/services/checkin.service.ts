// Copyright (C) 2026 Transport Reservation Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { normalizeLookupCode } from '#lib/domain/codes.ts';
import { AppError } from '../errors.ts';
import { getRepository } from '../repositories/index.ts';

export async function performCheckInService(rawCode: string, staffUserId: string) {
	const code = normalizeLookupCode(rawCode);
	if (code.length < 6 || code.length > 20) {
		throw new AppError('VALIDATION_FAILED', 400);
	}
	return getRepository().checkInTicket(code, staffUserId);
}

export async function lookupBookingForCheckIn(rawCode: string) {
	const code = normalizeLookupCode(rawCode);
	if (code.length !== 8) return null;
	return getRepository().getBookingByCode(code);
}

// Copyright (C) 2026 Transport Reservation Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { z } from 'zod';
import type { BusinessSettings } from '#lib/domain/types.ts';
import { AppError } from '../errors.ts';
import { getRepository } from '../repositories/index.ts';

const settingsUpdateSchema = z.object({
	hold_minutes_bank_transfer: z.coerce.number().int().min(5).max(1440),
	online_sales_close_minutes: z.coerce.number().int().min(0).max(1440),
	max_seats_per_booking: z.coerce.number().int().min(1).max(20),
	cancellation_cutoff_hours: z.coerce.number().int().min(0).max(720),
	refund_percent: z.coerce.number().int().min(0).max(100),
	bank_name: z.string().trim().max(80),
	bank_account_number: z
		.string()
		.trim()
		.max(40)
		.refine((v) => v === '' || /^[0-9\s-]+$/.test(v), 'Invalid account number'),
	bank_account_holder: z.string().trim().max(80),
	operator_name: z.string().trim().max(120),
	support_contact: z.string().trim().max(120)
});

export function isBankConfigured(settings: BusinessSettings): boolean {
	return (
		settings.bank_name.trim().length > 0 &&
		settings.bank_account_number.trim().length > 0 &&
		settings.bank_account_holder.trim().length > 0
	);
}

export async function getBusinessSettings(): Promise<BusinessSettings> {
	return getRepository().getSettings();
}

export async function updateBusinessSettings(
	rawInput: Record<string, unknown>,
	actorUserId: string
): Promise<BusinessSettings> {
	const parsed = settingsUpdateSchema.safeParse(rawInput);
	if (!parsed.success) {
		throw new AppError('VALIDATION_FAILED', 400, { issues: parsed.error.issues });
	}
	const repo = getRepository();
	const stringPatch: Record<string, string> = {};
	for (const [k, v] of Object.entries(parsed.data)) {
		stringPatch[k] = String(v);
	}
	const updated = await repo.updateSettings(stringPatch, actorUserId);
	await repo.writeAuditLog({
		actorUserId,
		action: 'settings.updated',
		entityType: 'settings',
		entityId: 'global',
		metadata: { keys: Object.keys(stringPatch) }
	});
	return updated;
}

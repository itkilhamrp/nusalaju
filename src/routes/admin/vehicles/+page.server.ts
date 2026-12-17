// Copyright (C) 2026 Transport Reservation Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { getRepository } from '#lib/server/repositories/index.ts';
import {
	bulkToggleSeatsActive,
	createVehicle,
	toggleSeatActive
} from '#lib/server/services/master-data.service.ts';
import { actionError } from '#lib/server/http.ts';
import { AppError } from '#lib/server/errors.ts';
import type { SeatClassRange } from '#lib/domain/layout.ts';
import type { SeatClass } from '#lib/domain/types.ts';

const VALID_CLASSES = new Set<SeatClass>(['economy', 'business', 'executive']);

function buildClassRanges(fd: FormData, layoutRows: number): SeatClassRange[] {
	const rawJson = String(fd.get('classRangesJson') ?? '').trim();
	if (rawJson) {
		try {
			const parsed = JSON.parse(rawJson);
			if (Array.isArray(parsed) && parsed.length > 0) {
				return parsed.map((item) => ({
					fromRow: Number(item.fromRow),
					toRow: Number(item.toRow),
					seatClass: String(item.seatClass) as SeatClass
				}));
			}
		} catch {
			throw new AppError('VALIDATION_FAILED', 400);
		}
	}

	const defaultRaw = String(fd.get('defaultSeatClass') ?? 'economy') as SeatClass;
	const defaultSeatClass: SeatClass = VALID_CLASSES.has(defaultRaw) ? defaultRaw : 'economy';
	return [{ fromRow: 1, toRow: layoutRows, seatClass: defaultSeatClass }];
}

function parseSeatIds(fd: FormData): string[] {
	const rawJson = String(fd.get('seatIdsJson') ?? '').trim();
	if (rawJson) {
		try {
			const parsed = JSON.parse(rawJson);
			if (Array.isArray(parsed)) {
				return parsed.map((v) => String(v ?? '').trim()).filter(Boolean);
			}
		} catch {
			throw new AppError('VALIDATION_FAILED', 400);
		}
	}
	return fd
		.getAll('seatIds')
		.map((v) => String(v ?? '').trim())
		.filter(Boolean);
}

export const load: PageServerLoad = async ({ url }) => {
	const repo = getRepository();
	const vehicles = await repo.listVehicles(false);
	const inspectId = url.searchParams.get('inspect') ?? '';
	const inspected = inspectId ? await repo.getVehicleWithSeats(inspectId) : null;
	return { vehicles, inspected };
};

export const actions: Actions = {
	create: async ({ request, locals }) => {
		if (!locals.user) throw redirect(303, '/login');
		const fd = await request.formData();
		const layoutRows = Number(fd.get('layoutRows') ?? 10);
		const layoutColumns = Number(fd.get('layoutColumns') ?? 4);
		const aisleRaw = String(fd.get('layoutAisleAfter') ?? '').trim();
		const layoutAisleAfter = aisleRaw === '' || aisleRaw === '0' ? null : Number(aisleRaw);

		try {
			const classRanges = buildClassRanges(fd, layoutRows);
			const created = await createVehicle(
				{
					code: String(fd.get('code') ?? '').trim().toUpperCase(),
					name: String(fd.get('name') ?? '').trim(),
					transportMode: String(fd.get('transportMode') ?? 'bus'),
					layoutRows,
					layoutColumns,
					layoutAisleAfter,
					classRanges
				},
				locals.user.id
			);
			return {
				created: true,
				createdVehicleId: created.vehicle.id,
				createdVehicleCode: created.vehicle.code,
				createdSeatCount: created.seats.length
			};
		} catch (err) {
			return actionError(err, locals.requestId);
		}
	},

	toggleSeat: async ({ request, locals }) => {
		if (!locals.user) throw redirect(303, '/login');
		const fd = await request.formData();
		try {
			const seat = await toggleSeatActive(
				String(fd.get('seatId') ?? ''),
				fd.get('isActive') === 'true',
				locals.user.id
			);
			return { toggledSeat: seat.seatLabel, toggledActive: seat.isActive };
		} catch (err) {
			return actionError(err, locals.requestId);
		}
	},

	bulkToggleSeats: async ({ request, locals }) => {
		if (!locals.user) throw redirect(303, '/login');
		const fd = await request.formData();
		try {
			const seatIds = parseSeatIds(fd);
			const isActive = fd.get('isActive') === 'true';
			const updated = await bulkToggleSeatsActive(seatIds, isActive, locals.user.id);
			return {
				bulkToggledCount: updated.length,
				bulkToggledActive: isActive,
				bulkToggledLabels: updated.map((s) => s.seatLabel)
			};
		} catch (err) {
			return actionError(err, locals.requestId);
		}
	}
};

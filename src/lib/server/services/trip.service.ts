// Copyright (C) 2026 Transport Reservation Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { z } from 'zod';
import type { SeatClass } from '#lib/domain/types.ts';
import { zonedTimeToUtc } from '#lib/domain/time.ts';
import { getEnv } from '../config/env.ts';
import { AppError } from '../errors.ts';
import { getRepository } from '../repositories/index.ts';

const fareItemSchema = z.object({
	seatClass: z.enum(['economy', 'business', 'executive']),
	priceIdr: z.coerce.number().int().min(0).max(100_000_000)
});

const createTripSchema = z.object({
	routeId: z.string().min(1),
	vehicleId: z.string().min(1),
	departureDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
	departureTime: z.string().regex(/^\d{2}:\d{2}$/),
	durationMinutes: z.coerce.number().int().min(10).max(10080),
	fares: z.array(fareItemSchema).min(1)
});

const bulkGenerateSchema = z.object({
	routeId: z.string().min(1),
	vehicleId: z.string().min(1),
	departureTime: z.string().regex(/^\d{2}:\d{2}$/),
	durationMinutes: z.coerce.number().int().min(10).max(10080),
	startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
	endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
	weekdays: z.array(z.coerce.number().int().min(0).max(6)).min(1),
	fares: z.array(fareItemSchema).min(1)
});

async function assertFaresCoverVehicle(
	vehicleId: string,
	fares: Array<{ seatClass: SeatClass; priceIdr: number }>
): Promise<void> {
	const vData = await getRepository().getVehicleWithSeats(vehicleId);
	if (!vData) throw new AppError('NOT_FOUND', 404);
	const requiredClasses = new Set(vData.seats.filter((s) => s.isActive).map((s) => s.seatClass));
	const providedClasses = new Set(fares.map((f) => f.seatClass));
	for (const req of requiredClasses) {
		if (!providedClasses.has(req)) {
			throw new AppError('VALIDATION_FAILED', 400, { missingFareClass: req });
		}
	}
}

export async function createSingleTrip(raw: Record<string, unknown>, actorUserId: string) {
	const parsed = createTripSchema.safeParse(raw);
	if (!parsed.success) throw new AppError('VALIDATION_FAILED', 400, { issues: parsed.error.issues });

	await assertFaresCoverVehicle(parsed.data.vehicleId, parsed.data.fares);
	const env = getEnv();
	const departureAt = zonedTimeToUtc(
		parsed.data.departureDate,
		parsed.data.departureTime,
		env.APP_TIMEZONE
	);
	const arrivalAt = new Date(departureAt.getTime() + parsed.data.durationMinutes * 60_000);

	const repo = getRepository();
	const trip = await repo.createTrip({
		routeId: parsed.data.routeId,
		vehicleId: parsed.data.vehicleId,
		departureAt,
		arrivalAt,
		fares: parsed.data.fares
	});
	await repo.writeAuditLog({
		actorUserId,
		action: 'trip.created',
		entityType: 'trip',
		entityId: trip.id,
		metadata: { departureAt: departureAt.toISOString() }
	});
	return trip;
}

export function expandBulkDates(
	startDate: string,
	endDate: string,
	weekdays: number[],
	departureTime: string,
	durationMinutes: number,
	timeZone: string
): Array<{ dateStr: string; departureAt: Date; arrivalAt: Date }> {
	const [sy, sm, sd] = startDate.split('-').map(Number);
	const [ey, em, ed] = endDate.split('-').map(Number);
	const start = new Date(Date.UTC(sy, sm - 1, sd));
	const end = new Date(Date.UTC(ey, em - 1, ed));
	if (end.getTime() < start.getTime()) {
		throw new AppError('VALIDATION_FAILED', 400);
	}
	const diffDays = Math.floor((end.getTime() - start.getTime()) / 86_400_000) + 1;
	if (diffDays > 92) {
		throw new AppError('VALIDATION_FAILED', 400, { maxDays: 92 });
	}
	const weekdaySet = new Set(weekdays);
	const slots: Array<{ dateStr: string; departureAt: Date; arrivalAt: Date }> = [];

	for (let i = 0; i < diffDays; i++) {
		const cur = new Date(start.getTime() + i * 86_400_000);
		if (!weekdaySet.has(cur.getUTCDay())) continue;
		const dateStr = `${cur.getUTCFullYear()}-${String(cur.getUTCMonth() + 1).padStart(2, '0')}-${String(cur.getUTCDate()).padStart(2, '0')}`;
		const departureAt = zonedTimeToUtc(dateStr, departureTime, timeZone);
		const arrivalAt = new Date(departureAt.getTime() + durationMinutes * 60_000);
		slots.push({ dateStr, departureAt, arrivalAt });
	}
	return slots;
}

export async function previewBulkTrips(raw: Record<string, unknown>) {
	const parsed = bulkGenerateSchema.safeParse(raw);
	if (!parsed.success) throw new AppError('VALIDATION_FAILED', 400, { issues: parsed.error.issues });

	await assertFaresCoverVehicle(parsed.data.vehicleId, parsed.data.fares);
	const env = getEnv();
	const slots = expandBulkDates(
		parsed.data.startDate,
		parsed.data.endDate,
		parsed.data.weekdays,
		parsed.data.departureTime,
		parsed.data.durationMinutes,
		env.APP_TIMEZONE
	);

	const repo = getRepository();
	const conflicts = await repo.findVehicleOverlappingTrips(
		parsed.data.vehicleId,
		slots.map((s) => ({ start: s.departureAt, end: s.arrivalAt }))
	);
	const conflictMs = new Set(conflicts.map((d) => d.getTime()));

	return {
		parsed: parsed.data,
		toCreate: slots.filter((s) => !conflictMs.has(s.departureAt.getTime())),
		toSkip: slots.filter((s) => conflictMs.has(s.departureAt.getTime()))
	};
}

export async function confirmBulkTrips(raw: Record<string, unknown>, actorUserId: string) {
	const preview = await previewBulkTrips(raw);
	const repo = getRepository();
	const result = await repo.createTripsBulk(
		preview.toCreate.map((s) => ({
			routeId: preview.parsed.routeId,
			vehicleId: preview.parsed.vehicleId,
			departureAt: s.departureAt,
			arrivalAt: s.arrivalAt,
			fares: preview.parsed.fares
		}))
	);
	await repo.writeAuditLog({
		actorUserId,
		action: 'trip.bulk_generated',
		entityType: 'trip',
		entityId: preview.parsed.routeId,
		metadata: {
			createdCount: result.created.length,
			skippedCount: result.skippedDepartures.length + preview.toSkip.length
		}
	});
	return result;
}

export async function cancelTripWithBookings(
	tripId: string,
	cancelReason: string,
	actorUserId: string
) {
	const trimmed = cancelReason.trim();
	if (trimmed.length < 2 || trimmed.length > 200) {
		throw new AppError('VALIDATION_FAILED', 400);
	}
	const repo = getRepository();
	const res = await repo.cancelTrip(tripId, trimmed, actorUserId);
	await repo.writeAuditLog({
		actorUserId,
		action: 'trip.cancelled',
		entityType: 'trip',
		entityId: tripId,
		metadata: { cancelReason: trimmed, cancelledBookings: res.cancelledBookings }
	});
	return res;
}

// Copyright (C) 2026 Transport Reservation Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { z } from 'zod';
import { generateSeatLayout, type SeatClassRange } from '#lib/domain/layout.ts';
import { AppError } from '../errors.ts';
import { getRepository } from '../repositories/index.ts';

const stationCreateSchema = z.object({
	code: z
		.string()
		.trim()
		.transform((v) => v.toUpperCase())
		.refine((v) => /^[A-Z0-9]{2,10}$/.test(v), 'Code must be 2-10 uppercase alphanumeric'),
	name: z.string().trim().min(2).max(120),
	city: z.string().trim().min(2).max(80),
	address: z.string().trim().max(240).nullable().optional().transform((v) => (v ? v : null))
});

const stationUpdateSchema = z.object({
	name: z.string().trim().min(2).max(120),
	city: z.string().trim().min(2).max(80),
	address: z.string().trim().max(240).nullable().optional().transform((v) => (v ? v : null)),
	isActive: z.boolean()
});

const vehicleCreateSchema = z.object({
	code: z.string().trim().min(2).max(30),
	name: z.string().trim().min(2).max(120),
	transportMode: z.enum(['bus', 'shuttle', 'train', 'ferry']),
	layoutRows: z.coerce.number().int().min(1).max(60),
	layoutColumns: z.coerce.number().int().min(1).max(8),
	layoutAisleAfter: z
		.union([z.literal(''), z.null(), z.undefined(), z.coerce.number().int()])
		.transform((v) => (v === '' || v === undefined || v === null ? null : Number(v))),
	classRanges: z.array(
		z.object({
			fromRow: z.coerce.number().int().min(1),
			toRow: z.coerce.number().int().min(1),
			seatClass: z.enum(['economy', 'business', 'executive'])
		})
	)
});

const bulkToggleSeatsSchema = z.object({
	seatIds: z.array(z.string().trim().min(1)).min(1).max(500),
	isActive: z.boolean()
});

export async function createStation(raw: Record<string, unknown>, actorUserId: string) {
	const parsed = stationCreateSchema.safeParse(raw);
	if (!parsed.success) throw new AppError('VALIDATION_FAILED', 400, { issues: parsed.error.issues });
	const repo = getRepository();
	const station = await repo.createStation(parsed.data);
	await repo.writeAuditLog({
		actorUserId,
		action: 'station.created',
		entityType: 'station',
		entityId: station.id,
		metadata: { code: station.code }
	});
	return station;
}

export async function updateStation(id: string, raw: Record<string, unknown>, actorUserId: string) {
	const parsed = stationUpdateSchema.safeParse(raw);
	if (!parsed.success) throw new AppError('VALIDATION_FAILED', 400, { issues: parsed.error.issues });
	const repo = getRepository();
	const station = await repo.updateStation(id, parsed.data);
	await repo.writeAuditLog({
		actorUserId,
		action: 'station.updated',
		entityType: 'station',
		entityId: station.id,
		metadata: { isActive: station.isActive }
	});
	return station;
}

export async function createRoute(
	originStationId: string,
	destinationStationId: string,
	actorUserId: string
) {
	if (!originStationId || !destinationStationId || originStationId === destinationStationId) {
		throw new AppError('VALIDATION_FAILED', 400);
	}
	const repo = getRepository();
	const route = await repo.createRoute(originStationId, destinationStationId);
	await repo.writeAuditLog({
		actorUserId,
		action: 'route.created',
		entityType: 'route',
		entityId: route.id,
		metadata: { originStationId, destinationStationId }
	});
	return route;
}

export async function createVehicle(raw: Record<string, unknown>, actorUserId: string) {
	const parsed = vehicleCreateSchema.safeParse(raw);
	if (!parsed.success) throw new AppError('VALIDATION_FAILED', 400, { issues: parsed.error.issues });

	let seats;
	try {
		seats = generateSeatLayout(
			parsed.data.layoutRows,
			parsed.data.layoutColumns,
			parsed.data.layoutAisleAfter,
			parsed.data.classRanges as SeatClassRange[]
		);
	} catch {
		throw new AppError('VALIDATION_FAILED', 400);
	}

	const repo = getRepository();
	const created = await repo.createVehicleWithSeats(
		{
			code: parsed.data.code,
			name: parsed.data.name,
			transportMode: parsed.data.transportMode,
			layoutRows: parsed.data.layoutRows,
			layoutColumns: parsed.data.layoutColumns,
			layoutAisleAfter: parsed.data.layoutAisleAfter
		},
		seats
	);
	await repo.writeAuditLog({
		actorUserId,
		action: 'vehicle.created',
		entityType: 'vehicle',
		entityId: created.vehicle.id,
		metadata: { code: created.vehicle.code, seats: created.seats.length }
	});
	return created;
}

export async function toggleSeatActive(seatId: string, isActive: boolean, actorUserId: string) {
	const repo = getRepository();
	const seat = await repo.toggleVehicleSeat(seatId, isActive);
	await repo.writeAuditLog({
		actorUserId,
		action: 'vehicle_seat.toggled',
		entityType: 'vehicle_seat',
		entityId: seat.id,
		metadata: { seatLabel: seat.seatLabel, isActive: seat.isActive }
	});
	return seat;
}

export async function bulkToggleSeatsActive(
	seatIds: string[],
	isActive: boolean,
	actorUserId: string
) {
	const uniqueIds = Array.from(new Set(seatIds.map((s) => s.trim()).filter(Boolean)));
	const parsed = bulkToggleSeatsSchema.safeParse({ seatIds: uniqueIds, isActive });
	if (!parsed.success) {
		throw new AppError('VALIDATION_FAILED', 400, { issues: parsed.error.issues });
	}

	const repo = getRepository();
	const updatedSeats = [];
	for (const id of parsed.data.seatIds) {
		const seat = await repo.toggleVehicleSeat(id, parsed.data.isActive);
		updatedSeats.push(seat);
	}

	const firstSeat = updatedSeats[0];
	await repo.writeAuditLog({
		actorUserId,
		action: 'vehicle_seat.bulk_toggled',
		entityType: 'vehicle',
		entityId: firstSeat?.vehicleId ?? 'unknown',
		metadata: {
			count: updatedSeats.length,
			seatLabels: updatedSeats.map((s) => s.seatLabel),
			isActive: parsed.data.isActive
		}
	});

	return updatedSeats;
}

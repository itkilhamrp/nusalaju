// Copyright (C) 2026 Transport Reservation Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { describe, expect, it } from 'vitest';
import { getRepository } from '#lib/server/repositories/index.ts';
import { bulkToggleSeatsActive } from '#lib/server/services/master-data.service.ts';

describe('v1.0.8 — bulkToggleSeatsActive', () => {
	it('disables and re-enables multiple seats in batch, deduplicates IDs, and writes a single audit log', async () => {
		const repo = getRepository();
		const admin = await repo.findUserByEmail('admin@demo.test');
		expect(admin).not.toBeNull();

		const vehicles = await repo.listVehicles(false);
		expect(vehicles.length).toBeGreaterThan(0);

		const vehicle = vehicles[0];
		const initial = await repo.getVehicleWithSeats(vehicle.id);
		expect(initial).not.toBeNull();
		const seats = initial!.seats;
		expect(seats.length).toBeGreaterThanOrEqual(4);

		const targetIds = [seats[0].id, seats[1].id, seats[2].id, seats[0].id]; // duplicate ID included
		const beforeLogs = await repo.listAuditLogs({ action: 'vehicle_seat.bulk_toggled', page: 1, pageSize: 50 });

		const disabled = await bulkToggleSeatsActive(targetIds, false, admin!.id);
		expect(disabled).toHaveLength(3);
		expect(disabled.every((s) => s.isActive === false)).toBe(true);
		expect(disabled.map((s) => s.seatLabel)).toEqual([
			seats[0].seatLabel,
			seats[1].seatLabel,
			seats[2].seatLabel
		]);

		const afterDisable = (await repo.getVehicleWithSeats(vehicle.id))!.seats;
		for (const id of [seats[0].id, seats[1].id, seats[2].id]) {
			expect(afterDisable.find((s) => s.id === id)?.isActive).toBe(false);
		}
		expect(afterDisable.find((s) => s.id === seats[3].id)?.isActive).toBe(true);

		// Verify single concise audit log entry added
		const afterLogs = await repo.listAuditLogs({ action: 'vehicle_seat.bulk_toggled', page: 1, pageSize: 50 });
		expect(afterLogs.total).toBe(beforeLogs.total + 1);
		expect(afterLogs.items[0].metadata).toMatchObject({
			count: 3,
			isActive: false
		});

		// Re-enable in batch so repo stays clean
		const reenabled = await bulkToggleSeatsActive([seats[0].id, seats[1].id, seats[2].id], true, admin!.id);
		expect(reenabled).toHaveLength(3);
		expect(reenabled.every((s) => s.isActive === true)).toBe(true);

		const afterEnable = (await repo.getVehicleWithSeats(vehicle.id))!.seats;
		for (const id of [seats[0].id, seats[1].id, seats[2].id]) {
			expect(afterEnable.find((s) => s.id === id)?.isActive).toBe(true);
		}
	});

	it('rejects empty seatIds array with VALIDATION_FAILED', async () => {
		const repo = getRepository();
		const admin = await repo.findUserByEmail('admin@demo.test');
		expect(admin).not.toBeNull();

		await expect(bulkToggleSeatsActive([], false, admin!.id)).rejects.toMatchObject({
			code: 'VALIDATION_FAILED',
			httpStatus: 400
		});
	});
});

// Copyright (C) 2026 Transport Reservation Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { describe, it, expect } from 'vitest';
import { getRepository } from '#lib/server/repositories/index.ts';
import { createVehicle } from '#lib/server/services/master-data.service.ts';
import { getAvailableSeatCount } from '#lib/domain/seat-availability.ts';
import type { TripSummary } from '#lib/domain/types.ts';

describe('v1.0.6 admin & staff regressions', () => {
	it('creates a multi-class vehicle with valid classRanges and exact seat distribution', async () => {
		const repo = getRepository();
		const admin = await repo.findUserByEmail('admin@demo.test');
		expect(admin).not.toBeNull();

		const created = await createVehicle(
			{
				code: `BUS-V106-${Date.now()}`,
				name: 'Bus Eksekutif V106',
				transportMode: 'bus',
				layoutRows: 10,
				layoutColumns: 4,
				layoutAisleAfter: 2,
				classRanges: [
					{ fromRow: 1, toRow: 2, seatClass: 'executive' },
					{ fromRow: 3, toRow: 4, seatClass: 'business' },
					{ fromRow: 5, toRow: 10, seatClass: 'economy' }
				]
			},
			admin!.id
		);

		expect(created.vehicle.code).toContain('BUS-V106-');
		expect(created.seats).toHaveLength(40);
		expect(created.seats.filter((s) => s.seatClass === 'executive')).toHaveLength(8);
		expect(created.seats.filter((s) => s.seatClass === 'business')).toHaveLength(8);
		expect(created.seats.filter((s) => s.seatClass === 'economy')).toHaveLength(24);
	});

	it('rejects vehicle creation when layoutAisleAfter >= layoutColumns', async () => {
		const repo = getRepository();
		const admin = await repo.findUserByEmail('admin@demo.test');
		expect(admin).not.toBeNull();

		await expect(
			createVehicle(
				{
					code: 'BUS-BAD',
					name: 'Bus Invalid Aisle',
					transportMode: 'bus',
					layoutRows: 8,
					layoutColumns: 4,
					layoutAisleAfter: 4,
					classRanges: [{ fromRow: 1, toRow: 8, seatClass: 'economy' }]
				},
				admin!.id
			)
		).rejects.toMatchObject({ code: 'VALIDATION_FAILED', httpStatus: 400 });
	});

	it('computes accurate remaining seats via getAvailableSeatCount instead of totalActiveSeats', () => {
		const mockTrip = {
			totalActiveSeats: 40,
			availableByClass: {
				economy: 14,
				business: 4,
				executive: 2
			}
		} as Pick<TripSummary, 'availableByClass'>;

		expect(getAvailableSeatCount(mockTrip)).toBe(20);
	});
});

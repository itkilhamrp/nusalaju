// Copyright (C) 2026 Transport Reservation Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { describe, expect, it } from 'vitest';
import { createPostgresRepository } from '#lib/server/repositories/postgres/index.ts';
import { checkClusterHealth, runLiveWriteReadProbe } from '#lib/server/db/client.ts';
import { generateSeatLayout } from '#lib/domain/layout.ts';
import { hashPassword } from '#lib/server/auth/password.ts';

const hasPostgres = Boolean(process.env.DATABASE_URL && process.env.DATA_SOURCE === 'postgres');

describe.runIf(hasPostgres)('PostgreSQL Concurrency & HA Integration Suite', () => {
	it('allows exactly 1 winner out of 20 parallel holds on the same seat', async () => {
		const repo = createPostgresRepository();
		const suffix = Math.random().toString(36).slice(2, 8).toUpperCase();
		const pw = await hashPassword('TestPass123!');
		const user = await repo.createUser({
			email: `par-${suffix}@test.local`,
			fullName: 'Parallel User',
			phone: '081211111111',
			passwordHash: pw,
			role: 'customer',
			mustChangePassword: false
		});
		const o = await repo.createStation({ code: `P${suffix.slice(0, 4)}`, name: 'Origin', city: 'JKT', address: null });
		const d = await repo.createStation({ code: `Q${suffix.slice(0, 4)}`, name: 'Dest', city: 'BDG', address: null });
		const route = await repo.createRoute(o.id, d.id);
		const { vehicle, seats } = await repo.createVehicleWithSeats(
			{
				code: `VP-${suffix}`,
				name: 'Parallel Bus',
				transportMode: 'bus',
				layoutRows: 2,
				layoutColumns: 2,
				layoutAisleAfter: 1
			},
			generateSeatLayout(2, 2, 1, [{ fromRow: 1, toRow: 2, seatClass: 'economy' }])
		);
		const dep = new Date(Date.now() + 24 * 60 * 60 * 1000);
		const trip = await repo.createTrip({
			routeId: route.id,
			vehicleId: vehicle.id,
			departureAt: dep,
			arrivalAt: new Date(dep.getTime() + 7200_000),
			fares: [{ seatClass: 'economy', priceIdr: 100000 }]
		});

		const results = await Promise.allSettled(
			Array.from({ length: 20 }, (_, i) =>
				repo.createOnlineBooking({
					tripId: trip.id,
					userId: user.id,
					contactName: `User ${i}`,
					contactPhone: '081211111111',
					contactEmail: null,
					seats: [{ vehicleSeatId: seats[0]!.id, passengerName: `Pax ${i}` }],
					idempotencyKey: `par-${suffix}-${i}`,
					holdMinutes: 30,
					onlineSalesCloseMinutes: 60,
					maxSeatsPerBooking: 6
				})
			)
		);

		const fulfilled = results.filter((r) => r.status === 'fulfilled');
		const rejected = results.filter((r) => r.status === 'rejected');
		expect(fulfilled).toHaveLength(1);
		expect(rejected).toHaveLength(19);
	});

	it('handles overlapping seat sets {A1,A2} vs {A2,A3} without deadlock', async () => {
		const repo = createPostgresRepository();
		const suffix = Math.random().toString(36).slice(2, 8).toUpperCase();
		const pw = await hashPassword('TestPass123!');
		const user = await repo.createUser({
			email: `ovl-${suffix}@test.local`,
			fullName: 'Overlap User',
			phone: '081222222222',
			passwordHash: pw,
			role: 'customer',
			mustChangePassword: false
		});
		const o = await repo.createStation({ code: `R${suffix.slice(0, 4)}`, name: 'Origin', city: 'JKT', address: null });
		const d = await repo.createStation({ code: `S${suffix.slice(0, 4)}`, name: 'Dest', city: 'BDG', address: null });
		const route = await repo.createRoute(o.id, d.id);
		const { vehicle, seats } = await repo.createVehicleWithSeats(
			{
				code: `VO-${suffix}`,
				name: 'Overlap Bus',
				transportMode: 'bus',
				layoutRows: 2,
				layoutColumns: 2,
				layoutAisleAfter: 1
			},
			generateSeatLayout(2, 2, 1, [{ fromRow: 1, toRow: 2, seatClass: 'economy' }])
		);
		const dep = new Date(Date.now() + 24 * 60 * 60 * 1000);
		const trip = await repo.createTrip({
			routeId: route.id,
			vehicleId: vehicle.id,
			departureAt: dep,
			arrivalAt: new Date(dep.getTime() + 7200_000),
			fares: [{ seatClass: 'economy', priceIdr: 100000 }]
		});

		const [r1, r2] = await Promise.allSettled([
			repo.createOnlineBooking({
				tripId: trip.id,
				userId: user.id,
				contactName: 'A',
				contactPhone: '081222222222',
				contactEmail: null,
				seats: [
					{ vehicleSeatId: seats[0]!.id, passengerName: 'P1' },
					{ vehicleSeatId: seats[1]!.id, passengerName: 'P2' }
				],
				idempotencyKey: `ovl1-${suffix}`,
				holdMinutes: 30,
				onlineSalesCloseMinutes: 60,
				maxSeatsPerBooking: 6
			}),
			repo.createOnlineBooking({
				tripId: trip.id,
				userId: user.id,
				contactName: 'B',
				contactPhone: '081222222222',
				contactEmail: null,
				seats: [
					{ vehicleSeatId: seats[2]!.id, passengerName: 'P3' },
					{ vehicleSeatId: seats[1]!.id, passengerName: 'P4' }
				],
				idempotencyKey: `ovl2-${suffix}`,
				holdMinutes: 30,
				onlineSalesCloseMinutes: 60,
				maxSeatsPerBooking: 6
			})
		]);

		const winners = [r1, r2].filter((r) => r.status === 'fulfilled');
		expect(winners).toHaveLength(1);
	});

	it('passes cluster health and live health_probe', async () => {
		const health = await checkClusterHealth();
		expect(health.ok).toBe(true);
		const probe = await runLiveWriteReadProbe();
		expect(probe.ok).toBe(true);
	});
});

// Copyright (C) 2026 Transport Reservation Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { describe, expect, it } from 'vitest';
import { normalizeLookupCode } from '#lib/domain/codes.ts';
import {
	buildModeSummaries,
	buildPopularRoutes,
	formatShortDuration
} from '#lib/domain/landing.ts';
import { getRepository } from '#lib/server/repositories/index.ts';
import { lookupBookingForCheckIn } from '#lib/server/services/checkin.service.ts';

describe('v1.0.9 landing aggregation & desktop check-in lookup', () => {
	it('normalizes booking and ticket lookup codes cleanly', () => {
		expect(normalizeLookupCode('  ab12cd34  ')).toBe('AB12CD34');
		expect(normalizeLookupCode('\ttk99887766ab\n')).toBe('TK99887766AB');
	});

	it('aggregates diverse popular routes (up to 8) and all 4 transport mode summaries', async () => {
		const repo = getRepository();
		const pool = await repo.searchTrips({
			timeZone: 'Asia/Jakarta',
			page: 1,
			pageSize: 100
		});

		const routes = buildPopularRoutes(pool.items, 8);
		expect(routes.length).toBeGreaterThan(0);
		expect(routes.length).toBeLessThanOrEqual(8);

		for (const route of routes) {
			expect(route.tripCount).toBeGreaterThanOrEqual(1);
			expect(route.minPriceIdr).toBeGreaterThan(0);
			expect(route.minDurationMinutes).toBeGreaterThanOrEqual(15);
			expect(route.imageUrl).toMatch(/^\/images\/mode-(bus|shuttle|train|ferry)\.webp$/);
		}

		const uniqueKeys = new Set(routes.map((r) => r.key));
		expect(uniqueKeys.size).toBe(routes.length);

		const summaries = buildModeSummaries(pool.items);
		expect(summaries.map((s) => s.mode)).toEqual(['bus', 'shuttle', 'train', 'ferry']);
		const activeModes = summaries.filter((s) => s.tripCount > 0);
		expect(activeModes.length).toBeGreaterThan(0);
		for (const m of activeModes) {
			expect(m.minPriceIdr).not.toBeNull();
			expect(m.minPriceIdr!).toBeGreaterThan(0);
		}
	});

	it('formats short trip durations accurately for id and en locales', () => {
		expect(formatShortDuration(195, 'id')).toBe('3j 15m');
		expect(formatShortDuration(195, 'en')).toBe('3h 15m');
		expect(formatShortDuration(120, 'id')).toBe('2j');
		expect(formatShortDuration(120, 'en')).toBe('2h');
		expect(formatShortDuration(45, 'id')).toBe('45m');
		expect(formatShortDuration(45, 'en')).toBe('45m');
	});

	it('performs read-only booking lookup for ?code= without mutating checkedInAt', async () => {
		const repo = getRepository();
		const trips = await repo.searchTrips({ timeZone: 'Asia/Jakarta', page: 1, pageSize: 5 });
		const firstTrip = trips.items[0];
		expect(firstTrip).toBeDefined();

		const seatMap = await repo.getTripSeatMap(firstTrip!.id);
		expect(seatMap).not.toBeNull();
		const openSeat = seatMap!.seats.find((s) => s.displayState === 'available');
		expect(openSeat).toBeDefined();

		const staff = await repo.findUserByEmail('staff@demo.test');
		expect(staff).not.toBeNull();

		const created = await repo.createCounterBooking({
			tripId: firstTrip!.id,
			staffUserId: staff!.id,
			contactName: 'Penumpang Uji CheckIn',
			contactPhone: '081234567890',
			contactEmail: null,
			seats: [{ vehicleSeatId: openSeat!.seat.id, passengerName: 'Penumpang Uji CheckIn' }],
			maxSeatsPerBooking: 6
		});

		const found = await lookupBookingForCheckIn(`  ${created.bookingCode.toLowerCase()} `);
		expect(found).not.toBeNull();
		expect(found!.bookingCode).toBe(created.bookingCode);
		expect(found!.seats.every((s) => s.checkedInAt === null)).toBe(true);

		// Invalid lengths return null cleanly without throwing
		expect(await lookupBookingForCheckIn('SHORT')).toBeNull();
		expect(await lookupBookingForCheckIn('TOO_LONG_TICKET_1234')).toBeNull();
	});
});

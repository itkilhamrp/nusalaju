// Copyright (C) 2026 Transport Reservation Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { describe, it, expect } from 'vitest';
import type { TripSummary } from '#lib/domain/types.ts';
import {
	buildQuickDateOptions,
	filterAndSortTrips,
	getZonedHour,
	matchesDepartureWindow
} from '#lib/domain/trip-search.ts';

function makeTrip(overrides: Partial<TripSummary> & { id: string }): TripSummary {
	return {
		id: overrides.id,
		routeId: 'r1',
		vehicleId: 'v1',
		departureAt: overrides.departureAt ?? new Date('2026-12-20T01:00:00Z'), // 08:00 WIB
		arrivalAt: overrides.arrivalAt ?? new Date('2026-12-20T04:00:00Z'), // 11:00 WIB (3h)
		status: 'scheduled',
		cancelReason: null,
		updatedAt: new Date('2026-12-01T00:00:00Z'),
		createdAt: new Date('2026-12-01T00:00:00Z'),
		originStation: {
			id: 's1',
			code: 'JKT',
			name: 'Terminal Kampung Rambutan',
			city: 'Jakarta',
			address: 'Jl. TB Simatupang',
			isActive: true,
			createdAt: new Date('2026-12-01T00:00:00Z'),
			updatedAt: new Date('2026-12-01T00:00:00Z')
		},
		destinationStation: {
			id: 's2',
			code: 'BDG',
			name: 'Terminal Leuwi Panjang',
			city: 'Bandung',
			address: 'Jl. Soekarno Hatta',
			isActive: true,
			createdAt: new Date('2026-12-01T00:00:00Z'),
			updatedAt: new Date('2026-12-01T00:00:00Z')
		},
		vehicle: {
			id: 'v1',
			code: 'NE-01',
			name: 'Nusantara Express',
			transportMode: 'bus',
			layoutRows: 8,
			layoutColumns: 4,
			layoutAisleAfter: 2,
			isActive: true,
			createdAt: new Date('2026-12-01T00:00:00Z'),
			updatedAt: new Date('2026-12-01T00:00:00Z')
		},
		fares: overrides.fares ?? [
			{ tripId: overrides.id, seatClass: 'economy', priceIdr: 120000 },
			{ tripId: overrides.id, seatClass: 'executive', priceIdr: 185000 }
		],
		minPriceIdr: overrides.minPriceIdr ?? 120000,
		availableByClass: overrides.availableByClass ?? {
			executive: 4,
			business: 0,
			economy: 10
		},
		totalActiveSeats: 32
	};
}

describe('trip-search domain logic', () => {
	const trips: TripSummary[] = [
		makeTrip({
			id: 'morning-cheap-slow',
			departureAt: new Date('2026-12-20T01:00:00Z'), // 08:00 WIB
			arrivalAt: new Date('2026-12-20T05:00:00Z'), // 4h
			minPriceIdr: 110000,
			fares: [{ tripId: 'morning-cheap-slow', seatClass: 'economy', priceIdr: 110000 }],
			availableByClass: { executive: 0, business: 0, economy: 3 }
		}),
		makeTrip({
			id: 'afternoon-fast-exec',
			departureAt: new Date('2026-12-20T06:00:00Z'), // 13:00 WIB
			arrivalAt: new Date('2026-12-20T08:00:00Z'), // 2h
			minPriceIdr: 180000,
			fares: [{ tripId: 'afternoon-fast-exec', seatClass: 'executive', priceIdr: 180000 }],
			availableByClass: { executive: 12, business: 0, economy: 0 }
		}),
		makeTrip({
			id: 'night-single-seat',
			departureAt: new Date('2026-12-20T12:30:00Z'), // 19:30 WIB
			arrivalAt: new Date('2026-12-20T15:30:00Z'), // 3h
			minPriceIdr: 150000,
			fares: [{ tripId: 'night-single-seat', seatClass: 'economy', priceIdr: 150000 }],
			availableByClass: { executive: 0, business: 0, economy: 1 }
		})
	];

	it('resolves zoned hour in Asia/Jakarta accurately', () => {
		expect(getZonedHour(new Date('2026-12-20T01:00:00Z'), 'Asia/Jakarta')).toBe(8);
		expect(matchesDepartureWindow(new Date('2026-12-20T01:00:00Z'), 'morning', 'Asia/Jakarta')).toBe(
			true
		);
		expect(
			matchesDepartureWindow(new Date('2026-12-20T12:30:00Z'), 'night', 'Asia/Jakarta')
		).toBe(true);
	});

	it('filters by minSeats (passenger count) and seatClass', () => {
		const for2 = filterAndSortTrips(trips, { minSeats: 2, timeZone: 'Asia/Jakarta' });
		expect(for2.map((t) => t.id)).toEqual(['morning-cheap-slow', 'afternoon-fast-exec']);

		const execOnly = filterAndSortTrips(trips, {
			minSeats: 2,
			seatClass: 'executive',
			timeZone: 'Asia/Jakarta'
		});
		expect(execOnly.map((t) => t.id)).toEqual(['afternoon-fast-exec']);
	});

	it('sorts by price_asc, duration_asc, and seats_desc', () => {
		expect(
			filterAndSortTrips(trips, { sortBy: 'price_asc', timeZone: 'Asia/Jakarta' }).map((t) => t.id)
		).toEqual(['morning-cheap-slow', 'night-single-seat', 'afternoon-fast-exec']);

		expect(
			filterAndSortTrips(trips, { sortBy: 'duration_asc', timeZone: 'Asia/Jakarta' }).map(
				(t) => t.id
			)
		).toEqual(['afternoon-fast-exec', 'night-single-seat', 'morning-cheap-slow']);

		expect(
			filterAndSortTrips(trips, { sortBy: 'seats_desc', timeZone: 'Asia/Jakarta' }).map((t) => t.id)
		).toEqual(['afternoon-fast-exec', 'morning-cheap-slow', 'night-single-seat']);
	});

	it('builds 7 quick date options with localized Today/Tomorrow labels', () => {
		const opts = buildQuickDateOptions(new Date('2026-12-16T08:00:00Z'), 'Asia/Jakarta', 'id', 7);
		expect(opts).toHaveLength(7);
		expect(opts[0]!.shortDay).toBe('Hari Ini');
		expect(opts[1]!.shortDay).toBe('Besok');
		expect(opts[0]!.iso).toBe('2026-12-16');
		expect(opts[1]!.iso).toBe('2026-12-17');
	});
});

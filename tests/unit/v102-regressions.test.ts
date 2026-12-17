// Copyright (C) 2026 Transport Reservation Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { describe, it, expect, beforeAll } from 'vitest';
import { getRepository } from '#lib/server/repositories/index.ts';
import { createCounterBookingService } from '#lib/server/services/booking.service.ts';
import {
	lookupBookingForCheckIn,
	performCheckInService
} from '#lib/server/services/checkin.service.ts';
import { createStation } from '#lib/server/services/master-data.service.ts';

describe('v1.0.2 regressions', () => {
	let staffUserId = '';
	let adminUserId = '';
	let tripId = '';
	let seatId = '';

	beforeAll(async () => {
		const repo = getRepository();
		const staff = await repo.findUserByEmail('staff@demo.test');
		const admin = await repo.findUserByEmail('admin@demo.test');
		expect(staff).toBeTruthy();
		expect(admin).toBeTruthy();
		staffUserId = staff!.id;
		adminUserId = admin!.id;

		const trips = await repo.searchTrips({ page: 1, pageSize: 5 });
		expect(trips.items.length).toBeGreaterThan(0);
		tripId = trips.items[0]!.id;

		const seatMap = await repo.getTripSeatMap(tripId);
		expect(seatMap).toBeTruthy();
		const freeSeat = seatMap!.seats.find((s) => s.displayState === 'available');
		expect(freeSeat).toBeTruthy();
		seatId = freeSeat!.seat.id;
	});

	it('creates a counter booking with contactEmail: null and cashReceived: true, then supports check-in lookup by 8-char booking code', async () => {
		const booking = await createCounterBookingService(
			{
				tripId,
				contactName: 'Bang Masi',
				contactPhone: '081234567890',
				contactEmail: null,
				seats: [{ vehicleSeatId: seatId, passengerName: 'Mas Banjar' }],
				cashReceived: true
			},
			staffUserId
		);

		expect(booking.status).toBe('confirmed');
		expect(booking.channel).toBe('counter');
		expect(booking.bookingCode).toHaveLength(8);
		expect(booking.seats).toHaveLength(1);
		expect(booking.seats[0]!.ticketCode).toHaveLength(12);

		// Lookup by 8-char booking code (fixes 404 when staff enters booking code instead of TKT-...)
		const lookedUp = await lookupBookingForCheckIn(booking.bookingCode);
		expect(lookedUp).toBeTruthy();
		expect(lookedUp!.bookingCode).toBe(booking.bookingCode);
		expect(lookedUp!.seats[0]!.checkedInAt).toBeNull();

		// Perform check-in using ticket code
		const checkedIn = await performCheckInService(booking.seats[0]!.ticketCode!, staffUserId);
		expect(checkedIn.bookingCode).toBe(booking.bookingCode);
		expect(checkedIn.passengerName).toBe('Mas Banjar');
		expect(checkedIn.checkedInAt).toBeInstanceOf(Date);
	});

	it('creates a station when address is null (optional blank field)', async () => {
		const station = await createStation(
			{
				code: 'SMG',
				name: 'Terminal Terboyo',
				city: 'Semarang',
				address: null
			},
			adminUserId
		);

		expect(station.code).toBe('SMG');
		expect(station.address).toBeNull();
	});
});

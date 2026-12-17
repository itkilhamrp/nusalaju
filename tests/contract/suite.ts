// Copyright (C) 2026 Transport Reservation Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { describe, expect, it } from 'vitest';
import type { AppRepository } from '#lib/server/repositories/types.ts';
import { generateSeatLayout } from '#lib/domain/layout.ts';
import { hashPassword } from '#lib/server/auth/password.ts';

export function runRepositoryContractSuite(
	suiteName: string,
	createRepo: () => Promise<AppRepository>
) {
	describe(`Repository Contract Suite (${suiteName})`, () => {
		it('runs full booking, payment verification, check-in, counter sale, and cancellation lifecycle', async () => {
			const repo = await createRepo();
			const pwHash = await hashPassword('Password123!');

			const uniqueSuffix = Math.random().toString(36).slice(2, 8).toUpperCase();
			const admin = await repo.createUser({
				email: `admin-${uniqueSuffix}@test.local`,
				fullName: 'Admin Test',
				phone: '081200000001',
				passwordHash: pwHash,
				role: 'admin',
				mustChangePassword: false
			});
			const customer = await repo.createUser({
				email: `cust-${uniqueSuffix}@test.local`,
				fullName: 'Customer Test',
				phone: '081200000002',
				passwordHash: pwHash,
				role: 'customer',
				mustChangePassword: false
			});

			const origin = await repo.createStation({
				code: `O${uniqueSuffix.slice(0, 4)}`,
				name: 'Origin Terminal',
				city: 'Jakarta',
				address: null
			});
			const dest = await repo.createStation({
				code: `D${uniqueSuffix.slice(0, 4)}`,
				name: 'Destination Terminal',
				city: 'Bandung',
				address: null
			});
			const route = await repo.createRoute(origin.id, dest.id);
			const { vehicle, seats } = await repo.createVehicleWithSeats(
				{
					code: `V-${uniqueSuffix}`,
					name: 'Bus Test',
					transportMode: 'bus',
					layoutRows: 2,
					layoutColumns: 2,
					layoutAisleAfter: 1
				},
				generateSeatLayout(2, 2, 1, [{ fromRow: 1, toRow: 2, seatClass: 'economy' }])
			);

			const dep = new Date(Date.now() + 24 * 60 * 60 * 1000);
			const arr = new Date(dep.getTime() + 3 * 60 * 60 * 1000);
			const trip = await repo.createTrip({
				routeId: route.id,
				vehicleId: vehicle.id,
				departureAt: dep,
				arrivalAt: arr,
				fares: [{ seatClass: 'economy', priceIdr: 100000 }]
			});

			// 1. Online booking hold
			const idemKey = `idem-${uniqueSuffix}`;
			const booking = await repo.createOnlineBooking({
				tripId: trip.id,
				userId: customer.id,
				contactName: 'Customer Test',
				contactPhone: '081200000002',
				contactEmail: customer.email,
				seats: [{ vehicleSeatId: seats[0]!.id, passengerName: 'Budi' }],
				idempotencyKey: idemKey,
				holdMinutes: 30,
				onlineSalesCloseMinutes: 60,
				maxSeatsPerBooking: 6
			});
			expect(booking.status).toBe('pending_payment');
			expect(booking.totalAmountIdr).toBe(100000);

			// 2. Idempotency replay returns same booking
			const replay = await repo.createOnlineBooking({
				tripId: trip.id,
				userId: customer.id,
				contactName: 'Customer Test',
				contactPhone: '081200000002',
				contactEmail: customer.email,
				seats: [{ vehicleSeatId: seats[0]!.id, passengerName: 'Budi' }],
				idempotencyKey: idemKey,
				holdMinutes: 30,
				onlineSalesCloseMinutes: 60,
				maxSeatsPerBooking: 6
			});
			expect(replay.id).toBe(booking.id);

			// 3. Double booking same seat fails with SEAT_UNAVAILABLE
			await expect(
				repo.createOnlineBooking({
					tripId: trip.id,
					userId: customer.id,
					contactName: 'Other',
					contactPhone: '081200000099',
					contactEmail: null,
					seats: [{ vehicleSeatId: seats[0]!.id, passengerName: 'Siti' }],
					idempotencyKey: `idem-other-${uniqueSuffix}`,
					holdMinutes: 30,
					onlineSalesCloseMinutes: 60,
					maxSeatsPerBooking: 6
				})
			).rejects.toMatchObject({ code: 'SEAT_UNAVAILABLE' });

			// 4. Upload proof -> verify payment -> confirmed with ticket code
			const payment = await repo.uploadPaymentProof(booking.id, 'proof-test.png', customer.id);
			const verified = await repo.verifyPayment(payment.id, admin.id);
			expect(verified.status).toBe('confirmed');
			const ticketCode = verified.seats[0]?.ticketCode;
			expect(ticketCode).toBeTruthy();

			// 5. Check-in succeeds once and rejects second scan
			const checked = await repo.checkInTicket(ticketCode!, admin.id);
			expect(checked.passengerName).toBe('Budi');
			await expect(repo.checkInTicket(ticketCode!, admin.id)).rejects.toMatchObject({
				code: 'TICKET_ALREADY_CHECKED_IN'
			});

			// 6. Walk-in counter sale immediately confirmed
			const counter = await repo.createCounterBooking({
				tripId: trip.id,
				staffUserId: admin.id,
				contactName: 'Walkin Guest',
				contactPhone: '081299999999',
				contactEmail: null,
				seats: [{ vehicleSeatId: seats[1]!.id, passengerName: 'Andi' }],
				maxSeatsPerBooking: 6
			});
			expect(counter.status).toBe('confirmed');
			expect(counter.seats[0]?.ticketCode).toBeTruthy();

			// 7. Staff cancellation + refund
			const cancelled = await repo.cancelBookingStaff(
				counter.id,
				admin.id,
				'Passenger requested cancel',
				'policy',
				75
			);
			expect(cancelled.status).toBe('cancelled');
			expect(cancelled.refundAmountIdr).toBe(75000);
			expect(cancelled.refundStatus).toBe('pending');
		});
	});
}

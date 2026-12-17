// Copyright (C) 2026 Transport Reservation Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { BookingSeatStatus, BookingStatus, SeatClass, SeatDisplayState } from './types.ts';

export interface ActiveSeatOccupancy {
	seatStatus: BookingSeatStatus;
	bookingStatus: BookingStatus;
	expiresAt: Date | null;
}

export function getAvailableSeatCount(trip: {
	availableByClass?: Partial<Record<SeatClass, number>> | null;
}): number {
	const byClass = trip.availableByClass;
	if (!byClass) return 0;
	return (byClass.economy ?? 0) + (byClass.business ?? 0) + (byClass.executive ?? 0);
}

export function evaluateSeatDisplayState(
	seatIsActive: boolean,
	occupancy: ActiveSeatOccupancy | null | undefined,
	now: Date
): SeatDisplayState {
	if (!seatIsActive) {
		return 'unavailable';
	}
	if (!occupancy || occupancy.seatStatus !== 'active') {
		return 'available';
	}
	if (occupancy.bookingStatus === 'confirmed') {
		return 'sold';
	}
	if (occupancy.bookingStatus === 'awaiting_verification') {
		return 'held';
	}
	if (
		occupancy.bookingStatus === 'pending_payment' &&
		occupancy.expiresAt !== null &&
		occupancy.expiresAt.getTime() > now.getTime()
	) {
		return 'held';
	}
	return 'available';
}

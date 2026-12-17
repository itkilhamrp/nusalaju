// Copyright (C) 2026 Transport Reservation Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { BookingStatus } from './types.ts';

export type BookingEvent =
	| 'online_checkout'
	| 'counter_sale'
	| 'proof_uploaded'
	| 'payment_verified'
	| 'payment_rejected'
	| 'hold_elapsed'
	| 'trip_departed'
	| 'cancel'
	| 'trip_cancelled';

export const TERMINAL_BOOKING_STATUSES: ReadonlySet<BookingStatus> = new Set([
	'cancelled',
	'expired'
]);

const TRANSITIONS: Record<BookingStatus | 'new', Partial<Record<BookingEvent, BookingStatus>>> = {
	new: {
		online_checkout: 'pending_payment',
		counter_sale: 'confirmed'
	},
	pending_payment: {
		proof_uploaded: 'awaiting_verification',
		hold_elapsed: 'expired',
		trip_departed: 'expired',
		cancel: 'cancelled',
		trip_cancelled: 'cancelled'
	},
	awaiting_verification: {
		payment_verified: 'confirmed',
		payment_rejected: 'pending_payment',
		trip_departed: 'expired',
		trip_cancelled: 'cancelled'
	},
	confirmed: {
		cancel: 'cancelled',
		trip_cancelled: 'cancelled'
	},
	cancelled: {},
	expired: {}
};

export function getNextBookingStatus(
	from: BookingStatus | 'new',
	event: BookingEvent
): BookingStatus | null {
	return TRANSITIONS[from]?.[event] ?? null;
}

export function canTransitionBooking(from: BookingStatus | 'new', event: BookingEvent): boolean {
	return getNextBookingStatus(from, event) !== null;
}

export function isTerminalBookingStatus(status: BookingStatus): boolean {
	return TERMINAL_BOOKING_STATUSES.has(status);
}

export function releasesSeatsOnTransition(to: BookingStatus): boolean {
	return to === 'cancelled' || to === 'expired';
}

// Copyright (C) 2026 Transport Reservation Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { BookingStatus, RefundChoice, RefundStatus } from './types.ts';

export interface RefundResult {
	refundAmountIdr: number;
	refundStatus: RefundStatus;
}

export function calculatePolicyRefund(totalAmountIdr: number, refundPercent: number): RefundResult {
	const clampedPercent = Math.max(0, Math.min(100, Math.trunc(refundPercent)));
	const refundAmountIdr = Math.floor((Math.trunc(totalAmountIdr) * clampedPercent) / 100);
	return {
		refundAmountIdr,
		refundStatus: refundAmountIdr > 0 ? 'pending' : 'none'
	};
}

export function calculateStaffRefund(
	bookingStatus: BookingStatus,
	totalAmountIdr: number,
	choice: RefundChoice,
	refundPercent: number
): RefundResult {
	if (bookingStatus !== 'confirmed') {
		return { refundAmountIdr: 0, refundStatus: 'none' };
	}
	if (choice === 'none') {
		return { refundAmountIdr: 0, refundStatus: 'none' };
	}
	if (choice === 'full') {
		const amount = Math.max(0, Math.trunc(totalAmountIdr));
		return { refundAmountIdr: amount, refundStatus: amount > 0 ? 'pending' : 'none' };
	}
	return calculatePolicyRefund(totalAmountIdr, refundPercent);
}

export function isWithinCustomerCancellationCutoff(
	now: Date,
	departureAt: Date,
	cutoffHours: number
): boolean {
	const cutoffMs = cutoffHours * 60 * 60 * 1000;
	return now.getTime() <= departureAt.getTime() - cutoffMs;
}

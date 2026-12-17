// Copyright (C) 2026 Transport Reservation Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { SeatClass, TripFare } from './types.ts';

export interface SeatPriceItem {
	vehicleSeatId: string;
	seatClass: SeatClass;
	priceIdr: number;
}

export function calculateBookingPricing(
	seats: Array<{ id: string; seatClass: SeatClass }>,
	fares: TripFare[]
): { items: SeatPriceItem[]; totalAmountIdr: number } {
	const fareMap = new Map<SeatClass, number>();
	for (const fare of fares) {
		if (!Number.isInteger(fare.priceIdr) || fare.priceIdr < 0) {
			throw new Error(`Invalid fare price for class ${fare.seatClass}`);
		}
		fareMap.set(fare.seatClass, fare.priceIdr);
	}

	const items: SeatPriceItem[] = [];
	let totalAmountIdr = 0;

	for (const seat of seats) {
		const price = fareMap.get(seat.seatClass);
		if (price === undefined) {
			throw new Error(`Missing fare for seat class ${seat.seatClass}`);
		}
		items.push({
			vehicleSeatId: seat.id,
			seatClass: seat.seatClass,
			priceIdr: price
		});
		totalAmountIdr += price;
	}

	return { items, totalAmountIdr };
}

export function formatIdr(amountIdr: number, locale: 'id' | 'en' = 'id'): string {
	return new Intl.NumberFormat(locale === 'id' ? 'id-ID' : 'en-ID', {
		style: 'currency',
		currency: 'IDR',
		maximumFractionDigits: 0,
		minimumFractionDigits: 0
	}).format(Math.trunc(amountIdr));
}

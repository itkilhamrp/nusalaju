// Copyright (C) 2026 Transport Reservation Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { Locale, SeatClass, TripSummary } from './types.ts';
import { formatZonedDate } from './time.ts';

export type TripSortBy = 'departure_asc' | 'price_asc' | 'duration_asc' | 'seats_desc';
export type DepartureTimeWindow = 'morning' | 'afternoon' | 'evening' | 'night';

export const VALID_SORT_BY = new Set<TripSortBy>([
	'departure_asc',
	'price_asc',
	'duration_asc',
	'seats_desc'
]);

export const VALID_TIME_WINDOWS = new Set<DepartureTimeWindow>([
	'morning',
	'afternoon',
	'evening',
	'night'
]);

export const VALID_SEAT_CLASSES = new Set<SeatClass>(['executive', 'business', 'economy']);

export function getTotalAvailableSeats(trip: Pick<TripSummary, 'availableByClass'>): number {
	return Object.values(trip.availableByClass).reduce((sum, n) => sum + (Number(n) || 0), 0);
}

export function getZonedHour(date: Date, timeZone: string): number {
	const parts = new Intl.DateTimeFormat('en-GB', {
		timeZone,
		hour: '2-digit',
		hour12: false
	}).formatToParts(date);
	const hourPart = parts.find((p) => p.type === 'hour')?.value ?? '0';
	const hour = Number.parseInt(hourPart, 10);
	return hour === 24 ? 0 : hour;
}

export function matchesDepartureWindow(
	date: Date,
	window: DepartureTimeWindow,
	timeZone: string
): boolean {
	const hour = getZonedHour(date, timeZone);
	switch (window) {
		case 'morning':
			return hour >= 0 && hour < 11;
		case 'afternoon':
			return hour >= 11 && hour < 15;
		case 'evening':
			return hour >= 15 && hour < 18;
		case 'night':
			return hour >= 18 && hour <= 23;
	}
}

export interface TripFilterSortOptions {
	minSeats?: number;
	seatClass?: SeatClass;
	departureWindow?: DepartureTimeWindow;
	sortBy?: TripSortBy;
	timeZone?: string;
}

export function filterAndSortTrips(
	trips: TripSummary[],
	options: TripFilterSortOptions
): TripSummary[] {
	const minSeats = Math.max(1, options.minSeats ?? 1);
	const tz = options.timeZone ?? 'Asia/Jakarta';
	const sortBy: TripSortBy = options.sortBy ?? 'departure_asc';

	const filtered = trips.filter((trip) => {
		if (options.seatClass) {
			const hasFare = trip.fares.some((f) => f.seatClass === options.seatClass);
			if (!hasFare) return false;
			if ((trip.availableByClass[options.seatClass] ?? 0) < minSeats) return false;
		} else {
			if (getTotalAvailableSeats(trip) < minSeats) return false;
		}

		if (options.departureWindow) {
			if (!matchesDepartureWindow(new Date(trip.departureAt), options.departureWindow, tz)) {
				return false;
			}
		}

		return true;
	});

	return filtered.sort((a, b) => {
		switch (sortBy) {
			case 'price_asc': {
				const priceA = options.seatClass
					? (a.fares.find((f) => f.seatClass === options.seatClass)?.priceIdr ?? a.minPriceIdr)
					: a.minPriceIdr;
				const priceB = options.seatClass
					? (b.fares.find((f) => f.seatClass === options.seatClass)?.priceIdr ?? b.minPriceIdr)
					: b.minPriceIdr;
				return priceA - priceB || new Date(a.departureAt).getTime() - new Date(b.departureAt).getTime();
			}
			case 'duration_asc': {
				const durA = new Date(a.arrivalAt).getTime() - new Date(a.departureAt).getTime();
				const durB = new Date(b.arrivalAt).getTime() - new Date(b.departureAt).getTime();
				return durA - durB || new Date(a.departureAt).getTime() - new Date(b.departureAt).getTime();
			}
			case 'seats_desc': {
				const seatsA = options.seatClass
					? (a.availableByClass[options.seatClass] ?? 0)
					: getTotalAvailableSeats(a);
				const seatsB = options.seatClass
					? (b.availableByClass[options.seatClass] ?? 0)
					: getTotalAvailableSeats(b);
				return seatsB - seatsA || new Date(a.departureAt).getTime() - new Date(b.departureAt).getTime();
			}
			case 'departure_asc':
			default:
				return new Date(a.departureAt).getTime() - new Date(b.departureAt).getTime();
		}
	});
}

export interface QuickDateOption {
	iso: string;
	shortDay: string;
	dateLabel: string;
	isToday: boolean;
	isTomorrow: boolean;
}

export function buildQuickDateOptions(
	now: Date,
	timeZone: string,
	locale: Locale,
	days = 7
): QuickDateOption[] {
	const out: QuickDateOption[] = [];
	const localeTag = locale === 'id' ? 'id-ID' : 'en-GB';
	const dayFmt = new Intl.DateTimeFormat(localeTag, { timeZone, weekday: 'short' });
	const dateFmt = new Intl.DateTimeFormat(localeTag, {
		timeZone,
		day: 'numeric',
		month: 'short'
	});

	for (let i = 0; i < days; i++) {
		const d = new Date(now.getTime() + i * 86_400_000);
		out.push({
			iso: formatZonedDate(d, timeZone),
			shortDay: i === 0 ? (locale === 'id' ? 'Hari Ini' : 'Today') : i === 1 ? (locale === 'id' ? 'Besok' : 'Tomorrow') : dayFmt.format(d),
			dateLabel: dateFmt.format(d),
			isToday: i === 0,
			isTomorrow: i === 1
		});
	}
	return out;
}

// Copyright (C) 2026 Transport Reservation Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { PageServerLoad } from './$types';
import type { SeatClass, TransportMode } from '#lib/domain/types.ts';
import { buildModeSummaries, buildPopularRoutes } from '#lib/domain/landing.ts';
import { getZonedDayRangeUtc } from '#lib/domain/time.ts';
import {
	buildQuickDateOptions,
	VALID_SEAT_CLASSES,
	VALID_SORT_BY,
	VALID_TIME_WINDOWS,
	type DepartureTimeWindow,
	type TripSortBy
} from '#lib/domain/trip-search.ts';
import { parsePageParam } from '#lib/server/http.ts';
import { getRepository } from '#lib/server/repositories/index.ts';
import { getBusinessSettings } from '#lib/server/services/settings.service.ts';

const VALID_MODES = new Set<TransportMode>(['bus', 'shuttle', 'train', 'ferry']);

export const load: PageServerLoad = async ({ url, locals }) => {
	const repo = getRepository();
	const [stations, settings] = await Promise.all([repo.listStations(true), getBusinessSettings()]);

	const maxSeats = settings.max_seats_per_booking;
	const origin = url.searchParams.get('origin') || '';
	const destination = url.searchParams.get('destination') || '';
	const rawDate = (url.searchParams.get('date') || '').trim();
	const hasExplicitDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDate);
	const date = hasExplicitDate ? rawDate : '';
	const rawMode = url.searchParams.get('mode') || '';
	const mode = VALID_MODES.has(rawMode as TransportMode) ? (rawMode as TransportMode) : undefined;

	const rawPassengers = Number.parseInt(url.searchParams.get('passengers') || '1', 10);
	const passengers = Number.isFinite(rawPassengers)
		? Math.max(1, Math.min(maxSeats, rawPassengers))
		: 1;

	const rawSort = url.searchParams.get('sort') || 'departure_asc';
	const sort: TripSortBy = VALID_SORT_BY.has(rawSort as TripSortBy)
		? (rawSort as TripSortBy)
		: 'departure_asc';

	const rawTimeWindow = url.searchParams.get('timeWindow') || '';
	const timeWindow = VALID_TIME_WINDOWS.has(rawTimeWindow as DepartureTimeWindow)
		? (rawTimeWindow as DepartureTimeWindow)
		: undefined;

	const rawSeatClass = url.searchParams.get('seatClass') || '';
	const seatClass = VALID_SEAT_CLASSES.has(rawSeatClass as SeatClass)
		? (rawSeatClass as SeatClass)
		: undefined;

	const page = parsePageParam(url);

	let dateStartUtc: Date | undefined;
	let dateEndUtc: Date | undefined;
	if (hasExplicitDate) {
		const range = getZonedDayRangeUtc(date, locals.timeZone);
		dateStartUtc = range.start;
		dateEndUtc = range.end;
	}

	const [results, featuredPool] = await Promise.all([
		repo.searchTrips({
			originStationId: origin || undefined,
			destinationStationId: destination || undefined,
			dateStartUtc,
			dateEndUtc,
			transportMode: mode,
			minSeats: passengers,
			seatClass,
			departureWindow: timeWindow,
			sortBy: sort,
			timeZone: locals.timeZone,
			page,
			pageSize: 20
		}),
		repo.searchTrips({
			timeZone: locals.timeZone,
			page: 1,
			pageSize: 100
		})
	]);

	const popularRoutes = buildPopularRoutes(featuredPool.items, 8);
	const modeSummaries = buildModeSummaries(featuredPool.items);
	const quickDates = buildQuickDateOptions(new Date(), locals.timeZone, locals.locale, 7);

	return {
		stations,
		operatorName: settings.operator_name,
		bankName: settings.bank_name,
		maxSeatsPerBooking: maxSeats,
		refundPercent: settings.refund_percent,
		holdMinutes: settings.hold_minutes_bank_transfer,
		cancellationCutoffHours: settings.cancellation_cutoff_hours,
		quickDates,
		hasExplicitDate,
		popularRoutes,
		modeSummaries,
		filters: {
			origin,
			destination,
			date,
			mode: mode ?? '',
			passengers: String(passengers),
			sort,
			timeWindow: timeWindow ?? '',
			seatClass: seatClass ?? ''
		},
		results
	};
};

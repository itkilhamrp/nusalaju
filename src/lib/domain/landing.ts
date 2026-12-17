// Copyright (C) 2026 Transport Reservation Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { TransportMode, TripSummary } from './types.ts';

export interface PopularRouteCard {
	key: string;
	originId: string;
	destinationId: string;
	originCity: string;
	originCode: string;
	destinationCity: string;
	destinationCode: string;
	transportMode: TransportMode;
	minPriceIdr: number;
	tripCount: number;
	minDurationMinutes: number;
	imageUrl: string;
	destinationImageUrl: string;
}

export interface TransportModeSummary {
	mode: TransportMode;
	tripCount: number;
	minPriceIdr: number | null;
	imageUrl: string;
}

export const ALL_TRANSPORT_MODES: readonly TransportMode[] = [
	'bus',
	'shuttle',
	'train',
	'ferry'
];

export const MODE_IMAGE_MAP: Record<TransportMode, string> = {
	bus: '/images/mode-bus.webp',
	shuttle: '/images/mode-shuttle.webp',
	train: '/images/mode-train.webp',
	ferry: '/images/mode-ferry.webp'
};

/**
 * Resolves a real local WebP destination photo for Indonesian cities,
 * falling back cleanly to the transport mode photo for other cities.
 */
export function resolveDestinationImage(city: string, mode: TransportMode): string {
	const norm = city.trim().toLowerCase();
	if (norm.includes('jakarta')) return '/images/dest-jakarta.webp';
	if (norm.includes('bandung')) return '/images/dest-bandung.webp';
	if (norm.includes('surabaya')) return '/images/dest-surabaya.webp';
	if (norm.includes('lampung') || norm.includes('bakauheni') || norm.includes('cilegon') || norm.includes('merak')) {
		return '/images/dest-lampung.webp';
	}
	return MODE_IMAGE_MAP[mode];
}

/**
 * Aggregates up to `maxRoutes` active popular routes from a pool of trips,
 * prioritizing mode diversity first (at least one route per available mode),
 * then ordering remaining routes by trip count and lowest starting fare.
 */
export function buildPopularRoutes(
	trips: readonly TripSummary[],
	maxRoutes: number = 8
): PopularRouteCard[] {
	const grouped = new Map<string, PopularRouteCard>();

	for (const trip of trips) {
		const routeKey = `${trip.originStation.id}:${trip.destinationStation.id}:${trip.vehicle.transportMode}`;
		const durationMin = Math.max(
			15,
			Math.round(
				(new Date(trip.arrivalAt).getTime() - new Date(trip.departureAt).getTime()) / 60_000
			)
		);
		const existing = grouped.get(routeKey);
		if (!existing) {
			const destImg = resolveDestinationImage(
				trip.destinationStation.city,
				trip.vehicle.transportMode
			);
			grouped.set(routeKey, {
				key: routeKey,
				originId: trip.originStation.id,
				destinationId: trip.destinationStation.id,
				originCity: trip.originStation.city,
				originCode: trip.originStation.code,
				destinationCity: trip.destinationStation.city,
				destinationCode: trip.destinationStation.code,
				transportMode: trip.vehicle.transportMode,
				minPriceIdr: trip.minPriceIdr,
				tripCount: 1,
				minDurationMinutes: durationMin,
				imageUrl: MODE_IMAGE_MAP[trip.vehicle.transportMode],
				destinationImageUrl: destImg
			});
		} else {
			existing.tripCount += 1;
			if (trip.minPriceIdr > 0 && (existing.minPriceIdr === 0 || trip.minPriceIdr < existing.minPriceIdr)) {
				existing.minPriceIdr = trip.minPriceIdr;
			}
			if (durationMin < existing.minDurationMinutes) {
				existing.minDurationMinutes = durationMin;
			}
		}
	}

	const sorted = [...grouped.values()].sort(
		(a, b) => b.tripCount - a.tripCount || a.minPriceIdr - b.minPriceIdr || a.key.localeCompare(b.key)
	);

	const picked: PopularRouteCard[] = [];
	const seenKeys = new Set<string>();
	const seenModes = new Set<TransportMode>();

	for (const card of sorted) {
		if (picked.length >= maxRoutes) break;
		if (!seenModes.has(card.transportMode)) {
			seenModes.add(card.transportMode);
			seenKeys.add(card.key);
			picked.push(card);
		}
	}

	for (const card of sorted) {
		if (picked.length >= maxRoutes) break;
		if (!seenKeys.has(card.key)) {
			seenKeys.add(card.key);
			picked.push(card);
		}
	}

	return picked;
}

/**
 * Summarizes active trip count and starting price per transport mode.
 */
export function buildModeSummaries(trips: readonly TripSummary[]): TransportModeSummary[] {
	const counts = new Map<TransportMode, number>();
	const minPrices = new Map<TransportMode, number>();

	for (const trip of trips) {
		const m = trip.vehicle.transportMode;
		counts.set(m, (counts.get(m) ?? 0) + 1);
		if (trip.minPriceIdr > 0) {
			const prev = minPrices.get(m);
			if (prev === undefined || trip.minPriceIdr < prev) {
				minPrices.set(m, trip.minPriceIdr);
			}
		}
	}

	return ALL_TRANSPORT_MODES.map((mode) => ({
		mode,
		tripCount: counts.get(mode) ?? 0,
		minPriceIdr: minPrices.get(mode) ?? null,
		imageUrl: MODE_IMAGE_MAP[mode]
	}));
}

export function formatShortDuration(minutes: number, locale: 'id' | 'en'): string {
	const safe = Math.max(0, Math.round(minutes));
	const h = Math.floor(safe / 60);
	const m = safe % 60;
	if (locale === 'id') {
		if (h > 0 && m > 0) return `${h}j ${m}m`;
		if (h > 0) return `${h}j`;
		return `${m}m`;
	}
	if (h > 0 && m > 0) return `${h}h ${m}m`;
	if (h > 0) return `${h}h`;
	return `${m}m`;
}

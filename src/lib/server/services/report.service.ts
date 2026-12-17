// Copyright (C) 2026 Transport Reservation Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { toCsv } from '#lib/domain/csv.ts';
import { formatZonedDateTime, zonedTimeToUtc } from '#lib/domain/time.ts';
import { getEnv } from '../config/env.ts';
import { AppError } from '../errors.ts';
import { getRepository } from '../repositories/index.ts';

function parseDateRangeUtc(startDate: string, endDate: string): { startUtc: Date; endUtc: Date } {
	if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate)) {
		throw new AppError('VALIDATION_FAILED', 400);
	}
	const env = getEnv();
	const startUtc = zonedTimeToUtc(startDate, '00:00:00', env.APP_TIMEZONE);
	const [ey, em, ed] = endDate.split('-').map(Number);
	const nextDay = new Date(Date.UTC(ey, em - 1, ed + 1));
	const nextStr = `${nextDay.getUTCFullYear()}-${String(nextDay.getUTCMonth() + 1).padStart(2, '0')}-${String(nextDay.getUTCDate()).padStart(2, '0')}`;
	const endUtc = zonedTimeToUtc(nextStr, '00:00:00', env.APP_TIMEZONE);
	if (endUtc.getTime() <= startUtc.getTime()) {
		throw new AppError('VALIDATION_FAILED', 400);
	}
	return { startUtc, endUtc };
}

export async function getReportsService(startDate: string, endDate: string) {
	const env = getEnv();
	const { startUtc, endUtc } = parseDateRangeUtc(startDate, endDate);
	const repo = getRepository();
	const [sales, occupancy] = await Promise.all([
		repo.getSalesReport(startUtc, endUtc, env.APP_TIMEZONE),
		repo.getOccupancyReport(startUtc, endUtc)
	]);
	return { sales, occupancy };
}

export async function exportSalesCsv(startDate: string, endDate: string): Promise<string> {
	const { sales } = await getReportsService(startDate, endDate);
	return toCsv(
		['Day', 'Route', 'Confirmed Bookings', 'Tickets Sold', 'Gross IDR', 'Refunds IDR', 'Net IDR'],
		sales.map((r) => [
			r.day,
			r.routeLabel,
			r.bookingsConfirmed,
			r.ticketsSold,
			r.grossIdr,
			r.refundsIdr,
			r.netIdr
		])
	);
}

export async function exportOccupancyCsv(startDate: string, endDate: string): Promise<string> {
	const env = getEnv();
	const { occupancy } = await getReportsService(startDate, endDate);
	return toCsv(
		['Departure', 'Route', 'Vehicle', 'Active Seats', 'Seats Sold', 'Occupancy %'],
		occupancy.map((r) => [
			formatZonedDateTime(r.departureAt, env.APP_TIMEZONE, 'en'),
			r.routeLabel,
			r.vehicleName,
			r.activeSeats,
			r.seatsSold,
			r.occupancyPercent
		])
	);
}

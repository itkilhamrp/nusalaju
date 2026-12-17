// Copyright (C) 2026 Transport Reservation Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

function getZonedParts(date: Date, timeZone: string): {
	year: number;
	month: number;
	day: number;
	hour: number;
	minute: number;
	second: number;
} {
	const dtf = new Intl.DateTimeFormat('en-US', {
		timeZone,
		year: 'numeric',
		month: '2-digit',
		day: '2-digit',
		hour: '2-digit',
		minute: '2-digit',
		second: '2-digit',
		hourCycle: 'h23'
	});
	const parts = dtf.formatToParts(date);
	const map = new Map(parts.map((p) => [p.type, p.value]));
	const rawHour = Number(map.get('hour') ?? '0');
	return {
		year: Number(map.get('year') ?? '0'),
		month: Number(map.get('month') ?? '1'),
		day: Number(map.get('day') ?? '1'),
		hour: rawHour === 24 ? 0 : rawHour,
		minute: Number(map.get('minute') ?? '0'),
		second: Number(map.get('second') ?? '0')
	};
}

/**
 * Converts a local wall-clock date (`YYYY-MM-DD`) and time (`HH:mm`) in the
 * given IANA timeZone into an exact UTC Date (DST-aware via iterative offset).
 */
export function zonedTimeToUtc(dateStr: string, timeStr: string, timeZone: string): Date {
	const dateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
	const timeMatch = /^(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(timeStr.trim());
	if (!dateMatch || !timeMatch) {
		throw new Error(`Invalid local date/time: ${dateStr} ${timeStr}`);
	}
	const year = Number(dateMatch[1]);
	const month = Number(dateMatch[2]);
	const day = Number(dateMatch[3]);
	const hour = Number(timeMatch[1]);
	const minute = Number(timeMatch[2]);
	const second = Number(timeMatch[3] ?? '0');

	const targetUtcMs = Date.UTC(year, month - 1, day, hour, minute, second);
	let guessMs = targetUtcMs;

	for (let i = 0; i < 4; i++) {
		const observed = getZonedParts(new Date(guessMs), timeZone);
		const observedMs = Date.UTC(
			observed.year,
			observed.month - 1,
			observed.day,
			observed.hour,
			observed.minute,
			observed.second
		);
		const diffMs = targetUtcMs - observedMs;
		if (diffMs === 0) break;
		guessMs += diffMs;
	}

	return new Date(guessMs);
}

export function getZonedDayRangeUtc(dateStr: string, timeZone: string): { start: Date; end: Date } {
	const start = zonedTimeToUtc(dateStr, '00:00:00', timeZone);
	const [y, m, d] = dateStr.split('-').map(Number);
	const nextDay = new Date(Date.UTC(y, m - 1, d + 1));
	const nextStr = `${nextDay.getUTCFullYear()}-${String(nextDay.getUTCMonth() + 1).padStart(2, '0')}-${String(nextDay.getUTCDate()).padStart(2, '0')}`;
	const end = zonedTimeToUtc(nextStr, '00:00:00', timeZone);
	return { start, end };
}

export function formatZonedDateTime(
	date: Date | string,
	timeZone: string,
	locale: 'id' | 'en' = 'id'
): string {
	const d = typeof date === 'string' ? new Date(date) : date;
	return new Intl.DateTimeFormat(locale === 'id' ? 'id-ID' : 'en-GB', {
		timeZone,
		year: 'numeric',
		month: 'short',
		day: '2-digit',
		hour: '2-digit',
		minute: '2-digit',
		hourCycle: 'h23'
	}).format(d);
}

export function formatZonedTime(
	date: Date | string,
	timeZone: string,
	locale: 'id' | 'en' = 'id'
): string {
	const d = typeof date === 'string' ? new Date(date) : date;
	return new Intl.DateTimeFormat(locale === 'id' ? 'id-ID' : 'en-GB', {
		timeZone,
		hour: '2-digit',
		minute: '2-digit',
		hourCycle: 'h23'
	}).format(d);
}

export function formatZonedDate(date: Date | string, timeZone: string): string {
	const d = typeof date === 'string' ? new Date(date) : date;
	const p = getZonedParts(d, timeZone);
	return `${p.year}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}`;
}

export function isValidIanaTimeZone(timeZone: string): boolean {
	try {
		new Intl.DateTimeFormat('en-US', { timeZone });
		return true;
	} catch {
		return false;
	}
}

export function formatDuration(
	start: Date | string,
	end: Date | string,
	locale: 'id' | 'en' = 'id'
): string {
	const s = typeof start === 'string' ? new Date(start) : start;
	const e = typeof end === 'string' ? new Date(end) : end;
	const totalMinutes = Math.max(0, Math.round((e.getTime() - s.getTime()) / 60_000));
	const hours = Math.floor(totalMinutes / 60);
	const mins = totalMinutes % 60;
	if (locale === 'id') {
		if (hours === 0) return `${mins}m`;
		if (mins === 0) return `${hours}j`;
		return `${hours}j ${mins}m`;
	}
	if (hours === 0) return `${mins}m`;
	if (mins === 0) return `${hours}h`;
	return `${hours}h ${mins}m`;
}

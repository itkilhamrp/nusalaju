// Copyright (C) 2026 Transport Reservation Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

const FORMULA_PREFIXES = new Set(['=', '+', '-', '@', '\t', '\r']);

export function sanitizeCsvCell(value: string | number | null | undefined): string {
	const raw = value === null || value === undefined ? '' : String(value);
	const safe = raw.length > 0 && FORMULA_PREFIXES.has(raw[0]) ? `'${raw}` : raw;
	if (/[",\r\n]/.test(safe)) {
		return `"${safe.replace(/"/g, '""')}"`;
	}
	return safe;
}

export function toCsv(headers: string[], rows: Array<Array<string | number | null | undefined>>): string {
	const lines = [
		headers.map((h) => sanitizeCsvCell(h)).join(','),
		...rows.map((row) => row.map((cell) => sanitizeCsvCell(cell)).join(','))
	];
	return `${lines.join('\r\n')}\r\n`;
}

// Copyright (C) 2026 Transport Reservation Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { SeatClass } from './types.ts';

export interface SeatClassRange {
	fromRow: number;
	toRow: number;
	seatClass: SeatClass;
}

export interface GeneratedSeatSpec {
	seatLabel: string;
	rowNumber: number;
	columnNumber: number;
	seatClass: SeatClass;
}

const COLUMN_LETTERS = 'ABCDEFGH';

export function generateSeatLayout(
	rows: number,
	columns: number,
	aisleAfter: number | null,
	classRanges: SeatClassRange[]
): GeneratedSeatSpec[] {
	if (!Number.isInteger(rows) || rows < 1 || rows > 60) {
		throw new Error('rows must be an integer between 1 and 60');
	}
	if (!Number.isInteger(columns) || columns < 1 || columns > 8) {
		throw new Error('columns must be an integer between 1 and 8');
	}
	if (aisleAfter !== null) {
		if (!Number.isInteger(aisleAfter) || aisleAfter < 1 || aisleAfter >= columns) {
			throw new Error('aisleAfter must be between 1 and columns - 1');
		}
	}
	if (classRanges.length === 0) {
		throw new Error('classRanges must cover every row');
	}

	const rowClass = new Map<number, SeatClass>();
	for (const range of classRanges) {
		if (
			!Number.isInteger(range.fromRow) ||
			!Number.isInteger(range.toRow) ||
			range.fromRow < 1 ||
			range.toRow > rows ||
			range.fromRow > range.toRow
		) {
			throw new Error('Invalid class range bounds');
		}
		for (let r = range.fromRow; r <= range.toRow; r++) {
			if (rowClass.has(r)) {
				throw new Error(`Overlapping seat class range on row ${r}`);
			}
			rowClass.set(r, range.seatClass);
		}
	}

	for (let r = 1; r <= rows; r++) {
		if (!rowClass.has(r)) {
			throw new Error(`Missing seat class coverage for row ${r}`);
		}
	}

	const seats: GeneratedSeatSpec[] = [];
	for (let r = 1; r <= rows; r++) {
		const seatClass = rowClass.get(r)!;
		for (let c = 1; c <= columns; c++) {
			seats.push({
				seatLabel: `${r}${COLUMN_LETTERS[c - 1]}`,
				rowNumber: r,
				columnNumber: c,
				seatClass
			});
		}
	}
	return seats;
}

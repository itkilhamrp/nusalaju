// Copyright (C) 2026 Transport Reservation Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { randomInt } from 'node:crypto';

export const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const BOOKING_CODE_LENGTH = 8;
export const TICKET_CODE_LENGTH = 12;

export function generateCode(length: number): string {
	let result = '';
	for (let i = 0; i < length; i++) {
		result += CODE_ALPHABET[randomInt(0, CODE_ALPHABET.length)];
	}
	return result;
}

export function generateBookingCode(): string {
	return generateCode(BOOKING_CODE_LENGTH);
}

export function generateTicketCode(): string {
	return generateCode(TICKET_CODE_LENGTH);
}

export function normalizeLookupCode(input: string): string {
	return input.trim().toUpperCase();
}

// Copyright (C) 2026 Transport Reservation Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

export const PHONE_MIN_DIGITS = 8;
export const PHONE_MAX_DIGITS = 15;

const PHONE_DIGITS_RE = /^[0-9]{8,15}$/;

/**
 * Strips every non-digit character and caps length at PHONE_MAX_DIGITS (15).
 * Used identically on client real-time input/paste and server normalization.
 */
export function sanitizePhoneDigits(raw: string, maxDigits = PHONE_MAX_DIGITS): string {
	return raw.replace(/\D/g, '').slice(0, maxDigits);
}

/**
 * Checks whether a sanitized phone string contains strictly 8–15 digits.
 */
export function isValidPhoneDigits(raw: string): boolean {
	return PHONE_DIGITS_RE.test(raw);
}

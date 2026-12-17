// Copyright (C) 2026 Transport Reservation Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

export type CashPaymentStatus = 'empty' | 'insufficient' | 'exact' | 'change';

export interface CashPaymentEvaluation {
	status: CashPaymentStatus;
	totalIdr: number;
	tenderedIdr: number | null;
	changeIdr: number;
	shortfallIdr: number;
	canSubmit: boolean;
}

/**
 * Strips all non-digits from cash input and caps at 10 digits (up to 9.99 billion IDR).
 */
export function sanitizeCashDigits(raw: string): string {
	const digits = raw.replace(/\D/g, '').slice(0, 10);
	return digits.replace(/^0+(?=\d)/, '');
}

/**
 * Formats pure digit string with Indonesian dot thousand separators (e.g. "200000" -> "200.000").
 */
export function formatCashDigits(digits: string): string {
	const clean = sanitizeCashDigits(digits);
	if (!clean) return '';
	return clean.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

/**
 * Parses a raw or formatted cash input string into a positive integer IDR amount, or null if empty.
 */
export function parseCashInput(raw: string): number | null {
	const clean = sanitizeCashDigits(raw);
	if (!clean) return null;
	const parsed = Number.parseInt(clean, 10);
	return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

/**
 * Generates up to 4 realistic Indonesian cash bill quick-pick amounts starting with exact total.
 */
export function computeQuickCashNominals(totalIdr: number): number[] {
	if (!Number.isFinite(totalIdr) || totalIdr <= 0) return [];
	const candidates = new Set<number>([totalIdr]);

	const step50k = Math.ceil(totalIdr / 50_000) * 50_000;
	const step100k = Math.ceil(totalIdr / 100_000) * 100_000;

	if (step50k > totalIdr) candidates.add(step50k);
	if (step100k > totalIdr) candidates.add(step100k);
	if (step100k + 50_000 > totalIdr) candidates.add(step100k + 50_000);
	if (step100k + 100_000 > totalIdr) candidates.add(step100k + 100_000);

	return [...candidates].sort((a, b) => a - b).slice(0, 4);
}

/**
 * Evaluates cash tendered vs total fare with zero ambiguity.
 * Submission is strictly blocked when empty or insufficient.
 */
export function evaluateCashPayment(
	totalIdr: number,
	tenderedIdr: number | null
): CashPaymentEvaluation {
	if (totalIdr <= 0 || tenderedIdr === null) {
		return {
			status: 'empty',
			totalIdr,
			tenderedIdr,
			changeIdr: 0,
			shortfallIdr: totalIdr > 0 ? totalIdr : 0,
			canSubmit: false
		};
	}

	if (tenderedIdr < totalIdr) {
		return {
			status: 'insufficient',
			totalIdr,
			tenderedIdr,
			changeIdr: 0,
			shortfallIdr: totalIdr - tenderedIdr,
			canSubmit: false
		};
	}

	if (tenderedIdr === totalIdr) {
		return {
			status: 'exact',
			totalIdr,
			tenderedIdr,
			changeIdr: 0,
			shortfallIdr: 0,
			canSubmit: true
		};
	}

	return {
		status: 'change',
		totalIdr,
		tenderedIdr,
		changeIdr: tenderedIdr - totalIdr,
		shortfallIdr: 0,
		canSubmit: true
	};
}

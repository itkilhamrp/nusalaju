// Copyright (C) 2026 Transport Reservation Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { beforeEach, describe, expect, it } from 'vitest';
import { sanitizeCsvCell, toCsv } from '#lib/domain/csv.ts';
import {
	checkRateLimit,
	enforceRateLimit,
	resetRateLimitsForTesting
} from '#lib/server/security/rate-limit.ts';
import { AppError } from '#lib/server/errors.ts';

describe('v1.0.7 sliding-window rate limiter', () => {
	beforeEach(() => {
		resetRateLimitsForTesting();
	});

	it('allows requests up to the limit and blocks the next within the window', () => {
		const t0 = 1_700_000_000_000;
		const r1 = checkRateLimit('login:127.0.0.1:a@b.test', 2, 60_000, t0);
		const r2 = checkRateLimit('login:127.0.0.1:a@b.test', 2, 60_000, t0 + 1_000);
		const r3 = checkRateLimit('login:127.0.0.1:a@b.test', 2, 60_000, t0 + 2_000);

		expect(r1).toEqual({ allowed: true, remaining: 1, retryAfterSeconds: 0 });
		expect(r2).toEqual({ allowed: true, remaining: 0, retryAfterSeconds: 0 });
		expect(r3.allowed).toBe(false);
		expect(r3.remaining).toBe(0);
		expect(r3.retryAfterSeconds).toBe(58);
	});

	it('allows again once the oldest timestamp expires outside the sliding window', () => {
		const t0 = 1_700_000_000_000;
		checkRateLimit('reg:10.0.0.1', 1, 10_000, t0);
		expect(checkRateLimit('reg:10.0.0.1', 1, 10_000, t0 + 5_000).allowed).toBe(false);
		expect(checkRateLimit('reg:10.0.0.1', 1, 10_000, t0 + 10_001).allowed).toBe(true);
	});

	it('enforceRateLimit throws AppError(RATE_LIMITED, 429) and sets retry-after header', () => {
		const headers: Record<string, string> = {};
		const setHeaders = (h: Record<string, string>) => Object.assign(headers, h);

		enforceRateLimit('pwd:user-1', 1, 30_000, setHeaders);
		expect(() => enforceRateLimit('pwd:user-1', 1, 30_000, setHeaders)).toThrow(AppError);
		try {
			enforceRateLimit('pwd:user-1', 1, 30_000, setHeaders);
		} catch (err) {
			expect(err).toBeInstanceOf(AppError);
			expect((err as AppError).code).toBe('RATE_LIMITED');
			expect((err as AppError).httpStatus).toBe(429);
		}
		expect(Number(headers['retry-after'])).toBeGreaterThan(0);
	});
});

describe('v1.0.7 CSV formula injection defense', () => {
	it('prefixes dangerous formula starters with a single quote', () => {
		expect(sanitizeCsvCell('=CMD|\' /C calc\'!A0')).toBe("'=CMD|' /C calc'!A0");
		expect(sanitizeCsvCell('+1+1')).toBe("'+1+1");
		expect(sanitizeCsvCell('-2+3')).toBe("'-2+3");
		expect(sanitizeCsvCell('@SUM(A1:A10)')).toBe("'@SUM(A1:A10)");
	});

	it('quotes cells containing commas or quotes properly', () => {
		expect(sanitizeCsvCell('Jakarta, "Pusat"')).toBe('"Jakarta, ""Pusat"""');
		const csv = toCsv(['Name', 'Note'], [['=HYPERLINK("http://evil")', 'OK']]);
		expect(csv).toContain(`"'=HYPERLINK(""http://evil"")",OK`);
	});
});

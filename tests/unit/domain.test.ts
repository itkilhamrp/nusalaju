// Copyright (C) 2026 Transport Reservation Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { describe, expect, it } from 'vitest';
import {
	canTransitionBooking,
	getNextBookingStatus,
	isTerminalBookingStatus,
	releasesSeatsOnTransition
} from '#lib/domain/booking-state.ts';
import { calculateBookingPricing, formatIdr } from '#lib/domain/pricing.ts';
import {
	calculatePolicyRefund,
	calculateStaffRefund,
	isWithinCustomerCancellationCutoff
} from '#lib/domain/refund.ts';
import { evaluateSeatDisplayState } from '#lib/domain/seat-availability.ts';
import {
	BOOKING_CODE_LENGTH,
	CODE_ALPHABET,
	TICKET_CODE_LENGTH,
	generateBookingCode,
	generateTicketCode,
	normalizeLookupCode
} from '#lib/domain/codes.ts';
import {
	formatZonedDate,
	getZonedDayRangeUtc,
	isValidIanaTimeZone,
	zonedTimeToUtc
} from '#lib/domain/time.ts';
import { compareSemver, isNewerVersion, parseSemver } from '#lib/domain/semver.ts';
import { generateSeatLayout } from '#lib/domain/layout.ts';
import { sanitizeCsvCell, toCsv } from '#lib/domain/csv.ts';
import { sanitizeRedirectTo } from '#lib/domain/redirect.ts';
import { hashPassword, verifyPassword } from '#lib/server/auth/password.ts';
import { detectImageMagicBytes } from '#lib/server/services/uploads.service.ts';

describe('booking-state', () => {
	it('allows valid transitions and blocks invalid transitions', () => {
		expect(getNextBookingStatus('new', 'online_checkout')).toBe('pending_payment');
		expect(getNextBookingStatus('new', 'counter_sale')).toBe('confirmed');
		expect(canTransitionBooking('pending_payment', 'proof_uploaded')).toBe(true);
		expect(canTransitionBooking('awaiting_verification', 'payment_verified')).toBe(true);
		expect(canTransitionBooking('awaiting_verification', 'payment_rejected')).toBe(true);
		expect(canTransitionBooking('confirmed', 'proof_uploaded')).toBe(false);
		expect(isTerminalBookingStatus('cancelled')).toBe(true);
		expect(isTerminalBookingStatus('expired')).toBe(true);
		expect(isTerminalBookingStatus('confirmed')).toBe(false);
		expect(releasesSeatsOnTransition('cancelled')).toBe(true);
		expect(releasesSeatsOnTransition('expired')).toBe(true);
		expect(releasesSeatsOnTransition('confirmed')).toBe(false);
	});
});

describe('pricing', () => {
	it('calculates exact integer IDR total and formats IDR', () => {
		const res = calculateBookingPricing(
			[
				{ id: 's1', seatClass: 'economy' },
				{ id: 's2', seatClass: 'business' }
			],
			[
				{ tripId: 't1', seatClass: 'economy', priceIdr: 120000 },
				{ tripId: 't1', seatClass: 'business', priceIdr: 185000 }
			]
		);
		expect(res.totalAmountIdr).toBe(305000);
		expect(res.items).toHaveLength(2);
		expect(formatIdr(120000, 'id')).toContain('120.000');
	});
});

describe('refund', () => {
	it('computes policy and staff refunds accurately', () => {
		expect(calculatePolicyRefund(200000, 75)).toEqual({
			refundAmountIdr: 150000,
			refundStatus: 'pending'
		});
		expect(calculatePolicyRefund(200000, 0)).toEqual({
			refundAmountIdr: 0,
			refundStatus: 'none'
		});
		expect(calculateStaffRefund('confirmed', 200000, 'full', 75)).toEqual({
			refundAmountIdr: 200000,
			refundStatus: 'pending'
		});
		expect(calculateStaffRefund('confirmed', 200000, 'none', 75)).toEqual({
			refundAmountIdr: 0,
			refundStatus: 'none'
		});
	});

	it('checks customer cancellation cutoff window', () => {
		const dep = new Date('2026-06-01T12:00:00Z');
		expect(isWithinCustomerCancellationCutoff(new Date('2026-06-01T05:00:00Z'), dep, 6)).toBe(true);
		expect(isWithinCustomerCancellationCutoff(new Date('2026-06-01T07:00:00Z'), dep, 6)).toBe(false);
	});
});

describe('seat-availability', () => {
	it('evaluates seat states including expired holds', () => {
		const now = new Date('2026-06-01T10:00:00Z');
		expect(evaluateSeatDisplayState(false, null, now)).toBe('unavailable');
		expect(evaluateSeatDisplayState(true, null, now)).toBe('available');
		expect(
			evaluateSeatDisplayState(
				true,
				{ seatStatus: 'active', bookingStatus: 'confirmed', expiresAt: null },
				now
			)
		).toBe('sold');
		expect(
			evaluateSeatDisplayState(
				true,
				{ seatStatus: 'active', bookingStatus: 'pending_payment', expiresAt: new Date('2026-06-01T10:20:00Z') },
				now
			)
		).toBe('held');
		expect(
			evaluateSeatDisplayState(
				true,
				{ seatStatus: 'active', bookingStatus: 'pending_payment', expiresAt: new Date('2026-06-01T09:50:00Z') },
				now
			)
		).toBe('available');
	});
});

describe('codes', () => {
	it('generates valid unambiguous booking and ticket codes', () => {
		const bCode = generateBookingCode();
		const tCode = generateTicketCode();
		expect(bCode).toHaveLength(BOOKING_CODE_LENGTH);
		expect(tCode).toHaveLength(TICKET_CODE_LENGTH);
		for (const ch of bCode + tCode) {
			expect(CODE_ALPHABET.includes(ch)).toBe(true);
		}
		expect(normalizeLookupCode(' ab-1234 ')).toBe('AB-1234');
	});
});

describe('time', () => {
	it('converts Asia/Jakarta local date+time to UTC and back', () => {
		const utc = zonedTimeToUtc('2026-06-15', '08:30', 'Asia/Jakarta');
		expect(utc.toISOString()).toBe('2026-06-15T01:30:00.000Z');
		expect(formatZonedDate(utc, 'Asia/Jakarta')).toBe('2026-06-15');
		const range = getZonedDayRangeUtc('2026-06-15', 'Asia/Jakarta');
		expect(range.start.toISOString()).toBe('2026-06-14T17:00:00.000Z');
		expect(range.end.toISOString()).toBe('2026-06-15T17:00:00.000Z');
		expect(isValidIanaTimeZone('Asia/Jakarta')).toBe(true);
		expect(isValidIanaTimeZone('Invalid/Zone')).toBe(false);
	});
});

describe('semver', () => {
	it('parses and compares semantic versions', () => {
		expect(parseSemver('v1.2.3')).toEqual({ major: 1, minor: 2, patch: 3 });
		expect(compareSemver('v1.0.0', 'v1.0.1')).toBe(-1);
		expect(compareSemver('v1.2.0', '1.2.0')).toBe(0);
		expect(isNewerVersion('v1.0.0', 'v1.1.0')).toBe(true);
		expect(isNewerVersion('v1.1.0', 'v1.0.9')).toBe(false);
	});
});

describe('layout', () => {
	it('generates seat labels for rows x columns', () => {
		const seats = generateSeatLayout(3, 4, 2, [{ fromRow: 1, toRow: 3, seatClass: 'economy' }]);
		expect(seats).toHaveLength(12);
		expect(seats[0]?.seatLabel).toBe('1A');
		expect(seats[3]?.seatLabel).toBe('1D');
		expect(seats[11]?.seatLabel).toBe('3D');
	});
});

describe('csv & redirect security helpers', () => {
	it('neutralizes CSV formula injection', () => {
		expect(sanitizeCsvCell('=CMD()')).toBe("'=CMD()");
		expect(sanitizeCsvCell('+123')).toBe("'+123");
		expect(sanitizeCsvCell('-10')).toBe("'-10");
		expect(sanitizeCsvCell('@SUM(A1)')).toBe("'@SUM(A1)");
		const csv = toCsv(['Name', 'Note'], [['Alice', '=1+1']]);
		expect(csv).toContain("'=1+1");
	});

	it('blocks open redirects', () => {
		expect(sanitizeRedirectTo('/bookings/ABC12345')).toBe('/bookings/ABC12345');
		expect(sanitizeRedirectTo('https://evil.example')).toBe('/');
		expect(sanitizeRedirectTo('//evil.example/path')).toBe('/');
		expect(sanitizeRedirectTo('javascript:alert(1)')).toBe('/');
	});
});

describe('password & image magic bytes', () => {
	it('hashes and verifies password using OWASP scrypt format', async () => {
		const hash = await hashPassword('S3cur3P@ss!');
		expect(hash.startsWith('scrypt$N=32768,r=8,p=3$')).toBe(true);
		expect(await verifyPassword('S3cur3P@ss!', hash)).toBe(true);
		expect(await verifyPassword('WrongPass!', hash)).toBe(false);
	});

	it('detects JPEG, PNG, WebP magic bytes and rejects spoofed files', () => {
		const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01]);
		const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);
		const webp = new Uint8Array([
			0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50
		]);
		const html = new TextEncoder().encode('<html><script>alert(1)</script></html>');
		expect(detectImageMagicBytes(jpeg)?.mime).toBe('image/jpeg');
		expect(detectImageMagicBytes(png)?.mime).toBe('image/png');
		expect(detectImageMagicBytes(webp)?.mime).toBe('image/webp');
		expect(detectImageMagicBytes(html)).toBeNull();
	});
});

// Copyright (C) 2026 Transport Reservation Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import fs from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { isValidPhoneDigits, sanitizePhoneDigits } from '../../src/lib/domain/phone.ts';
import {
	computeQuickCashNominals,
	evaluateCashPayment,
	formatCashDigits
} from '../../src/lib/domain/cash-register.ts';
import {
	canCustomerReplyToTicket,
	canRateSupportTicket,
	canStaffReplyToTicket
} from '../../src/lib/domain/support.ts';
import { resetRepositoryCache, getRepository } from '../../src/lib/server/repositories/index.ts';
import {
	claimSupportTicketService,
	closeSupportTicketService,
	createSupportTicketService,
	rateSupportTicketService,
	releaseSupportTicketService,
	reopenSupportTicketService,
	replySupportTicketService,
	resolveSupportTicketService,
	takeoverSupportTicketService
} from '../../src/lib/server/services/support.service.ts';
import { toSafeUser } from '../../src/lib/server/services/user.service.ts';

const ROOT = process.cwd();

function readSrc(relPath: string): string {
	return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

describe('v1.0.13 — Numeric Phone Input, POS Cash Register & Traveloka-Grade CS Live Chat', () => {
	beforeEach(() => {
		process.env.DATA_SOURCE = 'memory';
		resetRepositoryCache();
	});

	describe('Pillar 1: Real-Time Numeric-Only Phone Input', () => {
		it('strips all non-digit characters and enforces max 15 digits', () => {
			expect(sanitizePhoneDigits('+62 812-3456-7890abc!@#')).toBe('6281234567890');
			expect(sanitizePhoneDigits('081234567890123456789')).toBe('081234567890123');
			expect(sanitizePhoneDigits('abc-def')).toBe('');
		});

		it('validates strict 8..15 pure digit phone numbers', () => {
			expect(isValidPhoneDigits('081234567890')).toBe(true);
			expect(isValidPhoneDigits('08123456')).toBe(true);
			expect(isValidPhoneDigits('0812345')).toBe(false);
			expect(isValidPhoneDigits('+628123456789')).toBe(false);
			expect(isValidPhoneDigits('0812-3456-789')).toBe(false);
		});

		it('wires PhoneInput component across all 5 phone form pages', () => {
			const pages = [
				'src/routes/staff/counter/+page.svelte',
				'src/routes/trips/[tripId]/book/+page.svelte',
				'src/routes/register/+page.svelte',
				'src/routes/account/+page.svelte',
				'src/routes/admin/users/+page.svelte'
			];
			for (const p of pages) {
				expect(readSrc(p)).toContain('PhoneInput');
			}
		});
	});

	describe('Pillar 2: Zero-Ambiguity POS Cash Counter', () => {
		it('computes realistic IDR quick-pick nominals >= total without duplicates', () => {
			expect(computeQuickCashNominals(185_000)).toEqual([185_000, 200_000, 250_000, 300_000]);
			expect(computeQuickCashNominals(100_000)).toEqual([100_000, 150_000, 200_000]);
			expect(computeQuickCashNominals(0)).toEqual([]);
		});

		it('formats numeric cash digits with Indonesian thousand separators', () => {
			expect(formatCashDigits('200000')).toBe('200.000');
			expect(formatCashDigits('1500000')).toBe('1.500.000');
			expect(formatCashDigits('abc')).toBe('');
		});

		it('evaluates empty, insufficient, exact, and change cash payment states accurately', () => {
			expect(evaluateCashPayment(185_000, null)).toEqual({
				status: 'empty',
				totalIdr: 185_000,
				tenderedIdr: null,
				changeIdr: 0,
				shortfallIdr: 185_000,
				canSubmit: false
			});

			expect(evaluateCashPayment(185_000, 150_000)).toEqual({
				status: 'insufficient',
				totalIdr: 185_000,
				tenderedIdr: 150_000,
				changeIdr: 0,
				shortfallIdr: 35_000,
				canSubmit: false
			});

			expect(evaluateCashPayment(185_000, 185_000)).toEqual({
				status: 'exact',
				totalIdr: 185_000,
				tenderedIdr: 185_000,
				changeIdr: 0,
				shortfallIdr: 0,
				canSubmit: true
			});

			expect(evaluateCashPayment(185_000, 200_000)).toEqual({
				status: 'change',
				totalIdr: 185_000,
				tenderedIdr: 200_000,
				changeIdr: 15_000,
				shortfallIdr: 0,
				canSubmit: true
			});
		});

		it('uses CashPaymentBox with #C2410C total accent and removes ambiguous optional cash label on /staff/counter', () => {
			const counterPage = readSrc('src/routes/staff/counter/+page.svelte');
			const cashBox = readSrc('src/lib/components/staff/CashPaymentBox.svelte');
			expect(counterPage).toContain('CashPaymentBox');
			expect(counterPage).not.toContain('Opsional — Hitung Kembalian');
			expect(cashBox).toContain('#C2410C');
			expect(cashBox).toContain('computeQuickCashNominals');
		});
	});

	describe('Pillar 3: Traveloka-Grade Live Chat Anti-Collision, Resolution & CSAT', () => {
		it('evaluates pure ownership and CSAT eligibility guards accurately', () => {
			const staffA = { id: 'staff-a', role: 'staff' as const };
			const adminB = { id: 'admin-b', role: 'admin' as const };
			const customer = { id: 'cust-1', role: 'customer' as const };

			expect(canStaffReplyToTicket({ status: 'open', assignedStaffId: null }, staffA)).toBe(false);
			expect(canStaffReplyToTicket({ status: 'in_progress', assignedStaffId: 'staff-a' }, staffA)).toBe(true);
			expect(canStaffReplyToTicket({ status: 'in_progress', assignedStaffId: 'staff-a' }, adminB)).toBe(false);
			expect(canStaffReplyToTicket({ status: 'closed', assignedStaffId: 'staff-a' }, staffA)).toBe(false);

			expect(canCustomerReplyToTicket({ status: 'open', userId: 'cust-1' }, customer)).toBe(true);
			expect(canCustomerReplyToTicket({ status: 'closed', userId: 'cust-1' }, customer)).toBe(false);

			expect(canRateSupportTicket({ status: 'in_progress', userId: 'cust-1', assignedStaffId: 'staff-a', csatRating: null }, customer)).toBe(false);
			expect(canRateSupportTicket({ status: 'resolved', userId: 'cust-1', assignedStaffId: 'staff-a', csatRating: null }, customer)).toBe(true);
			expect(canRateSupportTicket({ status: 'closed', userId: 'cust-1', assignedStaffId: 'staff-a', csatRating: 5 }, customer)).toBe(false);
		});

		it('enforces exclusive claim, read-only observer lock, explicit takeover, resolve/reopen, close & CSAT 1–5', async () => {
			const repo = getRepository();
			const customer = toSafeUser((await repo.findUserByEmail('customer@demo.test'))!);
			const staff = toSafeUser((await repo.findUserByEmail('staff@demo.test'))!);
			const admin = toSafeUser((await repo.findUserByEmail('admin@demo.test'))!);

			// 1. Customer opens session
			const created = await createSupportTicketService(customer, {
				category: 'refund',
				subject: 'Status pengembalian dana tiket bus',
				message: 'Mohon cek status refund pesanan saya.',
				priority: 'normal'
			});
			expect(created.status).toBe('open');
			expect(created.assignedStaffId).toBeNull();

			// 2. Staff cannot reply before claiming
			await expect(
				replySupportTicketService(created.ticketCode, staff, 'Halo, sedang kami cek')
			).rejects.toMatchObject({ httpStatus: 409, code: 'TICKET_NOT_CLAIMED' });

			// 3. Staff claims session -> system join event added
			const claimed = await claimSupportTicketService(created.ticketCode, staff);
			expect(claimed.status).toBe('in_progress');
			expect(claimed.assignedStaffId).toBe(staff.id);
			expect(claimed.messages.at(-1)?.messageType).toBe('system');

			// 4. Another agent (Admin) cannot claim already claimed ticket or reply (anti-collision)
			await expect(
				claimSupportTicketService(created.ticketCode, admin)
			).rejects.toMatchObject({ httpStatus: 409, code: 'TICKET_ALREADY_CLAIMED' });
			await expect(
				replySupportTicketService(created.ticketCode, admin, 'Admin ikut nimbrung')
			).rejects.toMatchObject({ httpStatus: 409, code: 'TICKET_ASSIGNED_TO_OTHER' });

			// 5. Admin performs explicit takeover -> system handover event added, now Admin owns it
			const takenOver = await takeoverSupportTicketService(created.ticketCode, admin);
			expect(takenOver.assignedStaffId).toBe(admin.id);
			expect(takenOver.messages.at(-1)?.messageType).toBe('system');

			// Staff can no longer reply after takeover
			await expect(
				replySupportTicketService(created.ticketCode, staff, 'Staff coba balas setelah diambil alih')
			).rejects.toMatchObject({ httpStatus: 409, code: 'TICKET_ASSIGNED_TO_OTHER' });

			// 6. Admin releases back to queue, then Staff claims again
			const released = await releaseSupportTicketService(created.ticketCode, admin);
			expect(released.status).toBe('open');
			expect(released.assignedStaffId).toBeNull();
			await claimSupportTicketService(created.ticketCode, staff);

			// 7. Staff marks resolved -> customer reopens to continue -> staff resolves again
			const resolved1 = await resolveSupportTicketService(created.ticketCode, staff);
			expect(resolved1.status).toBe('resolved');

			const reopened = await reopenSupportTicketService(created.ticketCode, customer);
			expect(reopened.status).toBe('in_progress');

			const resolved2 = await resolveSupportTicketService(created.ticketCode, staff);
			expect(resolved2.status).toBe('resolved');

			// 8. Customer submits CSAT rating 5 -> auto-closes session with closedByRole='customer'
			const rated = await rateSupportTicketService(created.ticketCode, customer, {
				rating: 5,
				comment: 'Pelayanan cepat dan jelas.'
			});
			expect(rated.status).toBe('closed');
			expect(rated.csatRating).toBe(5);
			expect(rated.csatComment).toBe('Pelayanan cepat dan jelas.');
			expect(rated.closedByRole).toBe('customer');

			// 9. Double rating rejected & replies to closed transcript rejected (409)
			await expect(
				rateSupportTicketService(created.ticketCode, customer, { rating: 4 })
			).rejects.toMatchObject({ httpStatus: 409, code: 'TICKET_ALREADY_RATED' });
			await expect(
				replySupportTicketService(created.ticketCode, customer, 'Masih bisa kirim pesan?')
			).rejects.toMatchObject({ httpStatus: 409, code: 'TICKET_CLOSED' });
			await expect(
				closeSupportTicketService(created.ticketCode, staff)
			).resolves.toMatchObject({ status: 'closed' });
		});
	});
});

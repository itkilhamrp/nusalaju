// Copyright (C) 2026 Transport Reservation Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import fs from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { toSafeUser } from '#lib/server/services/user.service.ts';
import { canRateSupportTicket } from '#lib/domain/support.ts';
import {
	getQueueDeadline,
	getSupportAssignmentDisplayState,
	isQueueExpired
} from '#lib/domain/support-lifecycle.ts';
import { resetEnvCache } from '#lib/server/config/env.ts';
import { getRepository, resetRepositoryCache } from '#lib/server/repositories/index.ts';
import {
	claimSupportTicketService,
	closeSupportTicketService,
	createSupportTicketService,
	expireStaleSupportTicketsService,
	rateSupportTicketService,
	releaseSupportTicketService,
	requestTakeoverService
} from '#lib/server/services/support.service.ts';

function readSrc(relPath: string): string {
	return fs.readFileSync(path.join(process.cwd(), relPath), 'utf8');
}

describe('v1.0.15 — CS Attribution History, Requeue Timer Reset & State Machine Guards', () => {
	beforeEach(() => {
		process.env.DATA_SOURCE = 'memory';
		process.env.NODE_ENV = 'test';
		resetEnvCache();
		resetRepositoryCache();
	});

	it('classifies all 6 mutually exclusive assignment display states accurately', () => {
		expect(
			getSupportAssignmentDisplayState({
				status: 'open',
				assignedStaffId: null,
				lastHandledByStaffId: null
			})
		).toBe('queued_new');

		expect(
			getSupportAssignmentDisplayState({
				status: 'open',
				assignedStaffId: null,
				lastHandledByStaffId: 'staff-1'
			})
		).toBe('queued_returned');

		expect(
			getSupportAssignmentDisplayState({
				status: 'in_progress',
				assignedStaffId: 'staff-1',
				lastHandledByStaffId: 'staff-1'
			})
		).toBe('active_assigned');

		expect(
			getSupportAssignmentDisplayState({
				status: 'closed',
				assignedStaffId: 'staff-1',
				lastHandledByStaffId: 'staff-1'
			})
		).toBe('closed_assigned');

		expect(
			getSupportAssignmentDisplayState({
				status: 'closed',
				assignedStaffId: null,
				lastHandledByStaffId: 'staff-1'
			})
		).toBe('closed_after_release');

		expect(
			getSupportAssignmentDisplayState({
				status: 'closed',
				assignedStaffId: null,
				lastHandledByStaffId: null
			})
		).toBe('closed_never_claimed');
	});

	it('preserves prior agent attribution and CSAT eligibility on claim -> release -> customer close', async () => {
		const repo = getRepository();
		const customer = toSafeUser((await repo.findUserByEmail('customer@demo.test'))!);
		const staff = toSafeUser((await repo.findUserByEmail('staff@demo.test'))!);

		const created = await createSupportTicketService(customer, {
			category: 'payment',
			subject: 'Verifikasi transfer bank tertunda',
			message: 'Mohon bantu cek bukti transfer saya.'
		});
		expect(getSupportAssignmentDisplayState(created)).toBe('queued_new');
		expect(created.firstClaimedAt).toBeNull();
		expect(created.lastHandledByStaffId).toBeNull();

		const claimed = await claimSupportTicketService(created.ticketCode, staff);
		expect(getSupportAssignmentDisplayState(claimed)).toBe('active_assigned');
		expect(claimed.firstClaimedAt).toBeInstanceOf(Date);
		expect(claimed.lastHandledByStaffId).toBe(staff.id);
		expect(claimed.lastHandledByStaffName).toBe(staff.fullName);

		const released = await releaseSupportTicketService(created.ticketCode, staff);
		expect(getSupportAssignmentDisplayState(released)).toBe('queued_returned');
		expect(released.assignedStaffId).toBeNull();
		expect(released.lastHandledByStaffId).toBe(staff.id);
		expect(released.lastHandledByStaffName).toBe(staff.fullName);

		const closed = await closeSupportTicketService(
			created.ticketCode,
			customer,
			'Diakhiri oleh pelanggan'
		);
		expect(closed.status).toBe('closed');
		expect(closed.assignedStaffId).toBeNull();
		expect(closed.lastHandledByStaffId).toBe(staff.id);
		expect(closed.lastHandledByStaffName).toBe(staff.fullName);
		expect(getSupportAssignmentDisplayState(closed)).toBe('closed_after_release');
		expect(canRateSupportTicket(closed, customer)).toBe(true);

		const rated = await rateSupportTicketService(created.ticketCode, customer, {
			rating: 4,
			comment: 'Petugas awal responsif sebelum dikembalikan ke antrean'
		});
		expect(rated.csatRating).toBe(4);
	});

	it('resets queuedAt on release so tickets handled > 15m do not instantly auto-close', async () => {
		const repo = getRepository();
		const customer = toSafeUser((await repo.findUserByEmail('customer@demo.test'))!);
		const staff = toSafeUser((await repo.findUserByEmail('staff@demo.test'))!);

		const created = await createSupportTicketService(customer, {
			category: 'refund',
			subject: 'Pertanyaan proses refund tiket',
			message: 'Kapan dana refund masuk ke rekening saya?'
		});
		await claimSupportTicketService(created.ticketCode, staff);
		const released = await releaseSupportTicketService(created.ticketCode, staff);

		// Simulate ticket created 20 minutes before release, but queuedAt is at release time
		const releaseTime = released.queuedAt;
		const oldCreatedAt = new Date(releaseTime.getTime() - 20 * 60_000);
		const syntheticTicket = {
			status: 'open' as const,
			assignedStaffId: null,
			createdAt: oldCreatedAt,
			queuedAt: releaseTime
		};

		// 1 minute after release: MUST NOT be expired even though createdAt is 21m ago
		const oneMinAfterRelease = new Date(releaseTime.getTime() + 60_000);
		expect(isQueueExpired(syntheticTicket, 15, oneMinAfterRelease)).toBe(false);
		expect(getQueueDeadline(syntheticTicket, 15)?.getTime()).toBe(
			releaseTime.getTime() + 15 * 60_000
		);

		// 15m + 1s after release: MUST expire via service
		const after15m = new Date(releaseTime.getTime() + 15 * 60_000 + 1000);
		expect(isQueueExpired(syntheticTicket, 15, after15m)).toBe(true);

		const closedCount = await expireStaleSupportTicketsService(after15m);
		expect(closedCount).toBe(1);

		const afterExpire = await repo.getSupportTicketByCode(created.ticketCode);
		expect(afterExpire?.status).toBe('closed');
		expect(afterExpire?.closedByRole).toBe('system');
		expect(getSupportAssignmentDisplayState(afterExpire!)).toBe('closed_after_release');
		expect(afterExpire?.lastHandledByStaffId).toBe(staff.id);
	});

	it('keeps release idempotent and prevents duplicate system messages', async () => {
		const repo = getRepository();
		const customer = toSafeUser((await repo.findUserByEmail('customer@demo.test'))!);
		const staff = toSafeUser((await repo.findUserByEmail('staff@demo.test'))!);

		const created = await createSupportTicketService(customer, {
			category: 'schedule',
			subject: 'Cek jadwal keberangkatan malam',
			message: 'Apakah bus malam masih beroperasi?'
		});
		await claimSupportTicketService(created.ticketCode, staff);
		const firstRelease = await releaseSupportTicketService(created.ticketCode, staff);
		const msgCountAfterFirst = firstRelease.messages.length;

		const secondRelease = await releaseSupportTicketService(created.ticketCode, staff);
		expect(secondRelease.messages.length).toBe(msgCountAfterFirst);
		expect(secondRelease.assignedStaffId).toBeNull();
	});

	it('blocks self-claim/self-takeover by staff on their own ticket and blocks non-admin close on unclaimed tickets', async () => {
		const repo = getRepository();
		const customer = toSafeUser((await repo.findUserByEmail('customer@demo.test'))!);
		const staff = toSafeUser((await repo.findUserByEmail('staff@demo.test'))!);
		const admin = toSafeUser((await repo.findUserByEmail('admin@demo.test'))!);

		// 1. Staff creates a ticket as a user -> cannot self-claim or self-takeover
		const selfTicket = await createSupportTicketService(staff, {
			category: 'account',
			subject: 'Kendala akun internal staf',
			message: 'Mohon bantu periksa pengaturan akun saya.'
		});
		await expect(claimSupportTicketService(selfTicket.ticketCode, staff)).rejects.toMatchObject({
			code: 'SUPPORT_SELF_CLAIM_FORBIDDEN',
			httpStatus: 403
		});

		// Admin claims staff's ticket -> staff still cannot request takeover on their own ticket
		await claimSupportTicketService(selfTicket.ticketCode, admin);
		await expect(requestTakeoverService(selfTicket.ticketCode, staff)).rejects.toMatchObject({
			code: 'SUPPORT_SELF_CLAIM_FORBIDDEN',
			httpStatus: 403
		});

		// 2. Non-admin staff cannot close an unclaimed customer ticket directly
		const custTicket = await createSupportTicketService(customer, {
			category: 'checkin',
			subject: 'QR e-tiket tidak terbaca',
			message: 'Mohon bantuan untuk cetak ulang QR.'
		});
		await expect(closeSupportTicketService(custTicket.ticketCode, staff)).rejects.toMatchObject({
			code: 'TICKET_NOT_CLAIMED',
			httpStatus: 409
		});

		// Admin supervisor MAY close an unclaimed ticket
		const adminClosed = await closeSupportTicketService(
			custTicket.ticketCode,
			admin,
			'Ditutup supervisor karena duplikat'
		);
		expect(adminClosed.status).toBe('closed');
		expect(adminClosed.closedByRole).toBe('admin');
		expect(getSupportAssignmentDisplayState(adminClosed)).toBe('closed_never_claimed');
	});

	it('verifies SQL migration 005, SSE fingerprint, and UI 6-state attribution contracts', () => {
		const sql005 = readSrc('migrations/005_support_attribution_and_requeue.sql');
		expect(sql005).toContain('first_claimed_at');
		expect(sql005).toContain('last_handled_by_staff_id');
		expect(sql005).toContain('queued_at');
		expect(sql005).toContain('ON support_tickets (queued_at)');

		const sse = readSrc('src/routes/api/support/[ticketCode]/stream/+server.ts');
		expect(sse).toContain('ticket.lastHandledByStaffId');
		expect(sse).toContain('ticket.queuedAt.toISOString()');

		const staffDetail = readSrc('src/routes/staff/support/[ticketCode]/+page.svelte');
		expect(staffDetail).toContain('getSupportAssignmentDisplayState');
		expect(staffDetail).toContain('support.closedAfterReleaseLabel');
		expect(staffDetail).toContain('support.selfClaimNotice');

		const staffInbox = readSrc('src/routes/staff/support/+page.svelte');
		expect(staffInbox).toContain('getSupportAssignmentDisplayState');
		expect(staffInbox).toContain('support.viewArchive');

		const customerDetail = readSrc('src/routes/support/[ticketCode]/+page.svelte');
		expect(customerDetail).toContain('getSupportAssignmentDisplayState');
		expect(customerDetail).toContain('support.waitingNextAgentTitle');
		expect(customerDetail).toContain('support.csatForAgent');
	});
});

// Copyright (C) 2026 Transport Reservation Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import fs from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { toSafeUser } from '#lib/server/services/user.service.ts';
import { canRateSupportTicket } from '#lib/domain/support.ts';
import {
	canForceTakeover,
	formatCountdownMmSs,
	getQueueDeadline,
	getResolveDeadline,
	getTakeoverEscalationDeadline,
	isQueueExpired,
	isResolveExpired
} from '#lib/domain/support-lifecycle.ts';
import { resetEnvCache } from '#lib/server/config/env.ts';
import { getRepository, resetRepositoryCache } from '#lib/server/repositories/index.ts';
import {
	approveTakeoverService,
	cancelTakeoverService,
	claimSupportTicketService,
	closeSupportTicketService,
	createSupportTicketService,
	expireStaleSupportTicketsService,
	forceTakeoverService,
	rateSupportTicketService,
	rejectTakeoverService,
	requestTakeoverService,
	resolveSupportTicketService
} from '#lib/server/services/support.service.ts';

function readSrc(relPath: string): string {
	return fs.readFileSync(path.join(process.cwd(), relPath), 'utf8');
}

describe('v1.0.14 — CS Session Automation, Two-Party Handover & Closed-State Fixes', () => {
	beforeEach(() => {
		process.env.DATA_SOURCE = 'memory';
		process.env.NODE_ENV = 'test';
		resetEnvCache();
		resetRepositoryCache();
	});

	describe('Pure lifecycle deadline helpers', () => {
		it('computes queue, resolve, and takeover escalation deadlines and MM:SS countdowns', () => {
			const base = new Date('2026-12-16T08:00:00.000Z');
			const qDeadline = getQueueDeadline({ status: 'open', assignedStaffId: null, createdAt: base }, 15);
			expect(qDeadline?.toISOString()).toBe('2026-12-16T08:15:00.000Z');
			expect(
				getQueueDeadline({ status: 'in_progress', assignedStaffId: 'staff-1', createdAt: base }, 15)
			).toBeNull();

			expect(
				isQueueExpired(
					{ status: 'open', assignedStaffId: null, createdAt: base },
					15,
					new Date('2026-12-16T08:14:59.000Z')
				)
			).toBe(false);
			expect(
				isQueueExpired(
					{ status: 'open', assignedStaffId: null, createdAt: base },
					15,
					new Date('2026-12-16T08:15:00.000Z')
				)
			).toBe(true);

			const rDeadline = getResolveDeadline({ status: 'resolved', resolvedAt: base }, 5);
			expect(rDeadline?.toISOString()).toBe('2026-12-16T08:05:00.000Z');
			expect(
				isResolveExpired({ status: 'resolved', resolvedAt: base }, 5, new Date('2026-12-16T08:05:00.000Z'))
			).toBe(true);

			const escDeadline = getTakeoverEscalationDeadline(
				{ pendingTakeoverByStaffId: 'admin-1', pendingTakeoverRequestedAt: base },
				120
			);
			expect(escDeadline?.toISOString()).toBe('2026-12-16T08:02:00.000Z');
			expect(
				canForceTakeover(
					{ status: 'in_progress', pendingTakeoverByStaffId: 'admin-1', pendingTakeoverRequestedAt: base },
					120,
					new Date('2026-12-16T08:01:59.000Z')
				)
			).toBe(false);
			expect(
				canForceTakeover(
					{ status: 'in_progress', pendingTakeoverByStaffId: 'admin-1', pendingTakeoverRequestedAt: base },
					120,
					new Date('2026-12-16T08:02:00.000Z')
				)
			).toBe(true);

			expect(formatCountdownMmSs(899_000)).toBe('14:59');
			expect(formatCountdownMmSs(0)).toBe('00:00');
			expect(formatCountdownMmSs(-5000)).toBe('00:00');
		});
	});

	describe('1-Active-Session-Per-Customer Guard & Auto-Close', () => {
		it('blocks creating a second ticket while open/in_progress/resolved and allows after closed', async () => {
			const repo = getRepository();
			const customer = toSafeUser((await repo.findUserByEmail('customer@demo.test'))!);

			const first = await createSupportTicketService(customer, {
				category: 'payment',
				subject: 'Kendala verifikasi transfer pertama',
				message: 'Mohon bantu cek bukti transfer saya.'
			});

			await expect(
				createSupportTicketService(customer, {
					category: 'other',
					subject: 'Tiket kedua saat tiket pertama masih aktif',
					message: 'Seharusnya ditolak dengan 409 ACTIVE_SUPPORT_TICKET_EXISTS.'
				})
			).rejects.toMatchObject({ code: 'ACTIVE_SUPPORT_TICKET_EXISTS', httpStatus: 409 });

			await closeSupportTicketService(first.ticketCode, customer, 'Selesai oleh pelanggan');

			const second = await createSupportTicketService(customer, {
				category: 'checkin',
				subject: 'Tiket baru setelah sesi pertama ditutup',
				message: 'Sekarang diperbolehkan membuat tiket baru.'
			});
			expect(second.ticketCode).not.toBe(first.ticketCode);
		});

		it('auto-closes unclaimed open tickets after 15m, excludes from unassigned filter, and blocks CSAT', async () => {
			const repo = getRepository();
			const customer = toSafeUser((await repo.findUserByEmail('customer@demo.test'))!);

			const created = await createSupportTicketService(customer, {
				category: 'schedule',
				subject: 'Pertanyaan jadwal tanpa petugas 15 menit',
				message: 'Halo, apakah ada jadwal tambahan malam ini?'
			});

			// Before 15 minutes -> still open
			const before15 = new Date(created.createdAt.getTime() + 14 * 60_000);
			expect(await expireStaleSupportTicketsService(before15)).toBe(0);

			// At 15 minutes + 1s -> auto-closed by system
			const after15 = new Date(created.createdAt.getTime() + 15 * 60_000 + 1000);
			const expiredCount = await expireStaleSupportTicketsService(after15);
			expect(expiredCount).toBe(1);

			const closedTicket = (await repo.getSupportTicketByCode(created.ticketCode))!;
			expect(closedTicket.status).toBe('closed');
			expect(closedTicket.closedByRole).toBe('system');
			expect(closedTicket.assignedStaffId).toBeNull();
			expect(closedTicket.messages.some((m) => m.messageType === 'system')).toBe(true);

			// Must NOT appear in assignee=unassigned queue filter
			const unassignedList = await repo.listStaffSupportTickets({
				assignee: 'unassigned',
				page: 1,
				pageSize: 50
			});
			expect(unassignedList.items.some((t) => t.ticketCode === created.ticketCode)).toBe(false);

			// Must NOT allow CSAT rating when no agent handled it
			expect(canRateSupportTicket(closedTicket, customer)).toBe(false);
			await expect(
				rateSupportTicketService(created.ticketCode, customer, { rating: 1, comment: 'Belum dilayani' })
			).rejects.toMatchObject({ code: 'VALIDATION_FAILED', httpStatus: 400 });
		});

		it('auto-closes resolved tickets after 5m without customer confirmation and permits CSAT', async () => {
			const repo = getRepository();
			const customer = toSafeUser((await repo.findUserByEmail('customer@demo.test'))!);
			const staff = toSafeUser((await repo.findUserByEmail('staff@demo.test'))!);

			const created = await createSupportTicketService(customer, {
				category: 'refund',
				subject: 'Konfirmasi refund selesai',
				message: 'Mohon bantu proses refund.'
			});
			await claimSupportTicketService(created.ticketCode, staff);
			const resolved = await resolveSupportTicketService(created.ticketCode, staff);
			expect(resolved.resolvedAt).not.toBeNull();

			const after5 = new Date(resolved.resolvedAt!.getTime() + 5 * 60_000 + 1000);
			const expiredCount = await expireStaleSupportTicketsService(after5);
			expect(expiredCount).toBe(1);

			const closedTicket = (await repo.getSupportTicketByCode(created.ticketCode))!;
			expect(closedTicket.status).toBe('closed');
			expect(closedTicket.closedByRole).toBe('system');
			expect(closedTicket.assignedStaffId).toBe(staff.id);
			expect(canRateSupportTicket(closedTicket, customer)).toBe(true);
		});
	});

	describe('Two-Party Agent Takeover Confirmation & Admin Escalation', () => {
		it('enforces request -> reject/cancel -> approve flow and admin force-takeover after 120s', async () => {
			const repo = getRepository();
			const customer = toSafeUser((await repo.findUserByEmail('customer@demo.test'))!);
			const staff = toSafeUser((await repo.findUserByEmail('staff@demo.test'))!);
			const admin = toSafeUser((await repo.findUserByEmail('admin@demo.test'))!);

			const ticket = await createSupportTicketService(customer, {
				category: 'payment',
				subject: 'Uji serah terima dua arah petugas CS',
				message: 'Mohon bantu cek transaksi.'
			});
			await claimSupportTicketService(ticket.ticketCode, staff);

			// 1. Admin requests takeover -> owner remains staff
			const requested = await requestTakeoverService(ticket.ticketCode, admin, 'Shift selesai');
			expect(requested.assignedStaffId).toBe(staff.id);
			expect(requested.pendingTakeoverByStaffId).toBe(admin.id);

			// 2. Force takeover before 120s fails
			await expect(forceTakeoverService(ticket.ticketCode, admin)).rejects.toMatchObject({
				code: 'TAKEOVER_ESCALATION_NOT_READY',
				httpStatus: 409
			});

			// 3. Owner rejects takeover -> clears pending request
			const rejected = await rejectTakeoverService(ticket.ticketCode, staff);
			expect(rejected.assignedStaffId).toBe(staff.id);
			expect(rejected.pendingTakeoverByStaffId).toBeNull();

			// 4. Admin requests again and cancels
			await requestTakeoverService(ticket.ticketCode, admin);
			const cancelled = await cancelTakeoverService(ticket.ticketCode, admin);
			expect(cancelled.pendingTakeoverByStaffId).toBeNull();

			// 5. Admin requests again and staff approves -> ownership transfers cleanly
			await requestTakeoverService(ticket.ticketCode, admin);
			const approved = await approveTakeoverService(ticket.ticketCode, staff);
			expect(approved.assignedStaffId).toBe(admin.id);
			expect(approved.pendingTakeoverByStaffId).toBeNull();
			expect(
				approved.messages.some(
					(m) => m.messageType === 'system' && m.body.includes('mengambil alih percakapan')
				)
			).toBe(true);
		});
	});

	describe('UI & i18n Regression Guards', () => {
		it('renders noAgentClosed for closed unassigned tickets and never leaves uninterpolated {agent}', () => {
			const staffDetail = readSrc('src/routes/staff/support/[ticketCode]/+page.svelte');
			expect(staffDetail).toContain("support.noAgentClosed");
			expect(staffDetail).not.toContain("'support.takeoverConfirmTitle')");
			expect(staffDetail).toContain("isArchived");

			const supportIndex = readSrc('src/routes/support/+page.svelte');
			expect(supportIndex).toContain('data.activeTicket');
			expect(supportIndex).toContain('support.activeSessionGuardTitle');
		});
	});
});

// Copyright (C) 2026 Transport Reservation Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { beforeEach, describe, expect, it } from 'vitest';
import { resolveDestinationImage } from '#lib/domain/landing.ts';
import { canTransitionSupportStatus, generateSupportTicketCode } from '#lib/domain/support.ts';
import { resetRepositoryCache, getRepository } from '#lib/server/repositories/index.ts';
import {
	claimSupportTicketService,
	createSupportTicketService,
	getAuthorizedSupportTicketService,
	replySupportTicketService,
	updateSupportTicketStatusService
} from '#lib/server/services/support.service.ts';
import { toSafeUser } from '#lib/server/services/user.service.ts';

describe('v1.0.10 — Customer Service (CS) & Modular Landing Helpers', () => {
	beforeEach(() => {
		process.env.DATA_SOURCE = 'memory';
		resetRepositoryCache();
	});

	it('generates valid CS-prefixed support ticket codes', () => {
		const code = generateSupportTicketCode();
		expect(code).toMatch(/^CS[2-9A-HJ-NP-Z]{8}$/);
	});

	it('enforces role-based support status transition rules', () => {
		expect(canTransitionSupportStatus('open', 'closed', 'customer')).toBe(true);
		expect(canTransitionSupportStatus('resolved', 'in_progress', 'customer')).toBe(true);
		expect(canTransitionSupportStatus('closed', 'open', 'customer')).toBe(false);
		expect(canTransitionSupportStatus('open', 'in_progress', 'customer')).toBe(false);
		expect(canTransitionSupportStatus('open', 'in_progress', 'staff')).toBe(true);
		expect(canTransitionSupportStatus('in_progress', 'resolved', 'staff')).toBe(true);
		expect(canTransitionSupportStatus('resolved', 'closed', 'admin')).toBe(true);
	});

	it('completes full customer -> staff CS lifecycle with anti-IDOR and exclusive claim protection', async () => {
		const repo = getRepository();
		const customer = toSafeUser((await repo.findUserByEmail('customer@demo.test'))!);
		const staff = toSafeUser((await repo.findUserByEmail('staff@demo.test'))!);
		const otherCustomer = toSafeUser(
			await repo.createUser({
				email: 'other-customer@demo.test',
				passwordHash: 'hash',
				fullName: 'Other Customer',
				phone: '081200009999',
				role: 'customer',
				mustChangePassword: false
			})
		);

		const created = await createSupportTicketService(customer, {
			category: 'payment',
			subject: 'Konfirmasi bukti transfer belum berubah',
			message: 'Saya sudah unggah bukti transfer 10 menit lalu, mohon dibantu cek.',
			priority: 'urgent'
		});

		expect(created.ticketCode).toMatch(/^CS/);
		expect(created.status).toBe('open');
		expect(created.messages).toHaveLength(1);

		// Anti-IDOR: another customer cannot read or reply to this ticket
		await expect(
			getAuthorizedSupportTicketService(created.ticketCode, otherCustomer)
		).rejects.toMatchObject({ httpStatus: 403, code: 'FORBIDDEN' });
		await expect(
			replySupportTicketService(created.ticketCode, otherCustomer, 'Coba akses tiket orang lain')
		).rejects.toMatchObject({ httpStatus: 403, code: 'FORBIDDEN' });

		// Staff must claim session before replying (v1.0.13 anti-collision rule)
		await expect(
			replySupportTicketService(created.ticketCode, staff, 'Balas tanpa ambil sesi')
		).rejects.toMatchObject({ httpStatus: 409, code: 'TICKET_NOT_CLAIMED' });

		const claimed = await claimSupportTicketService(created.ticketCode, staff);
		expect(claimed.status).toBe('in_progress');
		expect(claimed.assignedStaffId).toBe(staff.id);
		expect(claimed.messages).toHaveLength(2);
		expect(claimed.messages[1].messageType).toBe('system');

		// Assigned staff replies
		const afterStaffReply = await replySupportTicketService(
			created.ticketCode,
			staff,
			'Halo, bukti pembayaran Anda sudah kami temukan dan sedang diverifikasi.'
		);
		expect(afterStaffReply.status).toBe('in_progress');
		expect(afterStaffReply.messages).toHaveLength(3);
		expect(afterStaffReply.assignedStaffId).toBe(staff.id);

		// Customer can close their own ticket
		const closed = await updateSupportTicketStatusService(created.ticketCode, customer, 'closed');
		expect(closed.status).toBe('closed');
	});

	it('maps seeded Indonesian cities to real local WebP destination photos with mode fallback', () => {
		expect(resolveDestinationImage('Jakarta', 'bus')).toBe('/images/dest-jakarta.webp');
		expect(resolveDestinationImage('Bandung', 'shuttle')).toBe('/images/dest-bandung.webp');
		expect(resolveDestinationImage('Surabaya', 'train')).toBe('/images/dest-surabaya.webp');
		expect(resolveDestinationImage('Lampung Selatan', 'ferry')).toBe('/images/dest-lampung.webp');
		expect(resolveDestinationImage('Cilegon', 'ferry')).toBe('/images/dest-lampung.webp');
		expect(resolveDestinationImage('Yogyakarta', 'train')).toBe('/images/mode-train.webp');
	});
});

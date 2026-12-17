// Copyright (C) 2026 Transport Reservation Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import fs from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { toSafeUser } from '#lib/server/services/user.service.ts';
import { resetEnvCache } from '#lib/server/config/env.ts';
import { getRepository, resetRepositoryCache } from '#lib/server/repositories/index.ts';
import {
	MAX_LISTENERS_PER_TICKET,
	getActiveSupportSubscriberCount,
	subscribeSupportTicket
} from '#lib/server/realtime/support-hub.ts';
import {
	cancelTakeoverService,
	claimSupportTicketService,
	closeSupportTicketService,
	createSupportTicketService,
	reopenSupportTicketService,
	replySupportTicketService,
	resolveSupportTicketService
} from '#lib/server/services/support.service.ts';

function readSrc(relPath: string): string {
	return fs.readFileSync(path.join(process.cwd(), relPath), 'utf8');
}

describe('v1.0.16 — Authentic Traveloka Hero Slideshow, Lighthouse SEO & CS Swarm Hardening', () => {
	beforeEach(() => {
		process.env.DATA_SOURCE = 'memory';
		process.env.NODE_ENV = 'test';
		resetEnvCache();
		resetRepositoryCache();
	});

	it('ships 4 authentic responsive hero WebP pairs with Lighthouse-friendly payload sizes and ATTRIBUTION.md', () => {
		expect(fs.existsSync(path.join(process.cwd(), 'ATTRIBUTION.md'))).toBe(true);
		for (let i = 1; i <= 4; i++) {
			const p1600 = path.join(process.cwd(), `static/images/hero/slide-${i}-1600.webp`);
			const p768 = path.join(process.cwd(), `static/images/hero/slide-${i}-768.webp`);
			expect(fs.existsSync(p1600)).toBe(true);
			expect(fs.existsSync(p768)).toBe(true);
			expect(fs.statSync(p1600).size).toBeLessThanOrEqual(165 * 1024);
			expect(fs.statSync(p768).size).toBeLessThanOrEqual(60 * 1024);
		}
	});

	it('configures Lighthouse SEO assets, dynamic html lang, 30s sweeper, and LCP fetchpriority', () => {
		expect(fs.existsSync(path.join(process.cwd(), 'static/robots.txt'))).toBe(true);
		expect(fs.existsSync(path.join(process.cwd(), 'src/routes/sitemap.xml/+server.ts'))).toBe(true);
		expect(readSrc('src/app.html')).toContain('<html lang="%lang%">');
		expect(readSrc('src/hooks.server.ts')).toContain('startSweeper(30_000)');
		expect(readSrc('src/hooks.server.ts')).toContain("html.replace('%lang%', event.locals.locale)");
		expect(readSrc('src/routes/+page.svelte')).toContain('fetchpriority="high"');
		expect(readSrc('src/lib/components/landing/LandingHeroSearch.svelte')).toContain(
			'prefers-reduced-motion: reduce'
		);
	});

	it('blocks observer staff from reopening another agent resolved ticket (CS-1)', async () => {
		const repo = getRepository();
		const customer = toSafeUser((await repo.findUserByEmail('customer@demo.test'))!);
		const staffA = toSafeUser((await repo.findUserByEmail('staff@demo.test'))!);
		const staffBRecord = await repo.createUser({
			fullName: 'Staff Observer B',
			email: 'staff-b@demo.test',
			phone: '08123450099',
			passwordHash: 'hash',
			role: 'staff',
			mustChangePassword: false
		});
		const staffB = toSafeUser(staffBRecord);

		const created = await createSupportTicketService(customer, {
			category: 'payment',
			subject: 'Konfirmasi transfer bank tertunda',
			message: 'Mohon bantu cek pembayaran saya yang belum berubah statusnya.'
		});
		await claimSupportTicketService(created.ticketCode, staffA);
		await resolveSupportTicketService(created.ticketCode, staffA);

		await expect(reopenSupportTicketService(created.ticketCode, staffB)).rejects.toMatchObject({
			code: 'TICKET_ASSIGNED_TO_OTHER',
			httpStatus: 409
		});

		// Assigned owner can still reopen
		const reopened = await reopenSupportTicketService(created.ticketCode, staffA);
		expect(reopened.status).toBe('in_progress');
		expect(reopened.resolvedAt).toBeNull();
	});

	it('auto-reopens a resolved ticket when customer sends a direct text reply (CS-2)', async () => {
		const repo = getRepository();
		const customer = toSafeUser((await repo.findUserByEmail('customer@demo.test'))!);
		const staff = toSafeUser((await repo.findUserByEmail('staff@demo.test'))!);

		const created = await createSupportTicketService(customer, {
			category: 'schedule',
			subject: 'Jadwal keberangkatan berubah',
			message: 'Apakah jadwal keberangkatan sore hari masih tersedia?'
		});
		await claimSupportTicketService(created.ticketCode, staff);
		await resolveSupportTicketService(created.ticketCode, staff);

		const afterReply = await replySupportTicketService(
			created.ticketCode,
			customer,
			'Maaf, saya masih butuh bantuan perubahan tanggal keberangkatan.'
		);
		expect(afterReply.status).toBe('in_progress');
		expect(afterReply.resolvedAt).toBeNull();
	});

	it('rejects cancelTakeover on closed tickets with TICKET_CLOSED (CS-3)', async () => {
		const repo = getRepository();
		const customer = toSafeUser((await repo.findUserByEmail('customer@demo.test'))!);
		const staff = toSafeUser((await repo.findUserByEmail('staff@demo.test'))!);

		const created = await createSupportTicketService(customer, {
			category: 'checkin',
			subject: 'Bantuan e-ticket QR',
			message: 'QR tidak muncul di halaman tiket saya.'
		});
		await claimSupportTicketService(created.ticketCode, staff);
		await closeSupportTicketService(created.ticketCode, customer);

		await expect(cancelTakeoverService(created.ticketCode, staff)).rejects.toMatchObject({
			code: 'TICKET_CLOSED',
			httpStatus: 409
		});
	});

	it('caps SSE hub listeners per ticket and cleans up cleanly on unsubscribe (CS-6)', () => {
		const code = 'CSTESTCAP1';
		const unsubs: Array<() => void> = [];
		for (let i = 0; i < MAX_LISTENERS_PER_TICKET + 10; i++) {
			unsubs.push(subscribeSupportTicket(code, () => {}));
		}
		expect(getActiveSupportSubscriberCount(code)).toBe(MAX_LISTENERS_PER_TICKET);
		for (const u of unsubs) u();
		expect(getActiveSupportSubscriberCount(code)).toBe(0);
	});
});

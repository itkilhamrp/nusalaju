// Copyright (C) 2026 Transport Reservation Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
	buildSupportFaqItems,
	filterSupportFaqItems
} from '../../src/lib/domain/support-faq.ts';
import type { SupportTicketDetail } from '../../src/lib/domain/support.ts';
import {
	getActiveSupportSubscriberCount,
	publishSupportTicketUpdate,
	subscribeSupportTicket
} from '../../src/lib/server/realtime/support-hub.ts';
import idDict from '../../src/lib/i18n/id.json';
import enDict from '../../src/lib/i18n/en.json';

const ROOT = process.cwd();

function readSrc(relPath: string): string {
	return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

describe('v1.0.12 Nusalaju Branding, Help Center, Color Tokens & Real-Time SSE Hub', () => {
	it('uses unique Nusalaju user-facing brand identity across i18n, BrandLogo, and AppShell', () => {
		expect(idDict['app.name']).toBe('Nusalaju');
		expect(enDict['app.name']).toBe('Nusalaju');

		const brandLogo = readSrc('src/lib/components/ui/BrandLogo.svelte');
		expect(brandLogo).toContain('Nusalaju');
		expect(brandLogo).toContain("variant?: 'light' | 'dark'");

		const appShell = readSrc('src/lib/components/ui/AppShell.svelte');
		expect(appShell).toContain('BrandLogo');
		expect(appShell).toContain('bg-[#1C2930]');
		expect(appShell).toContain('v1.0.18');
	});

	it('defines WCAG 2.2 AA Traveloka-style price orange (#C2410C) and footer navy (#1C2930)', () => {
		const css = readSrc('src/app.css');
		expect(css).toContain('--color-price: #c2410c;');
		expect(css).toContain('--color-footer-navy: #1c2930;');

		const hero = readSrc('src/lib/components/landing/LandingHeroSearch.svelte');
		const results = readSrc('src/lib/components/landing/LandingTripResults.svelte');
		const popular = readSrc('src/lib/components/landing/LandingPopularRoutes.svelte');
		const tripDetail = readSrc('src/routes/trips/[tripId]/+page.svelte');
		const bookPage = readSrc('src/routes/trips/[tripId]/book/+page.svelte');

		expect(hero).toContain('#C2410C');
		expect(results).toContain('#C2410C');
		expect(popular).toContain('#C2410C');
		expect(tripDetail).toContain('#C2410C');
		expect(bookPage).toContain('#C2410C');
	});

	it('provides inline searchable Help Center FAQs without /guide# redirect loops', () => {
		const policy = {
			holdMinutes: 30,
			cutoffHours: 6,
			refundPercent: 75,
			maxSeats: 6,
			bankName: 'Bank Mandiri'
		};
		const idItems = buildSupportFaqItems('id', policy);
		const enItems = buildSupportFaqItems('en', policy);
		expect(idItems.length).toBeGreaterThanOrEqual(6);
		expect(enItems.length).toBe(idItems.length);

		const refundMatches = filterSupportFaqItems(idItems, 'refund', '');
		expect(refundMatches.length).toBeGreaterThanOrEqual(1);
		expect(refundMatches.some((item) => item.category === 'refund')).toBe(true);

		const byCat = filterSupportFaqItems(enItems, '', 'checkin');
		expect(byCat.length).toBeGreaterThanOrEqual(1);
		expect(byCat.every((item) => item.category === 'checkin')).toBe(true);

		const supportPage = readSrc('src/routes/support/+page.svelte');
		expect(supportPage).not.toMatch(/href=["']\/guide#/);
		expect(supportPage).toContain('<details');
		expect(supportPage).toContain('buildSupportFaqItems');
	});

	it('publishes real-time support ticket events and cleans up subscribers without memory leaks', () => {
		const ticketCode = 'SUP-UNIT-TEST-01';
		const received: Array<{ type: string; ticketCode: string; messageCount: number }> = [];

		expect(getActiveSupportSubscriberCount(ticketCode)).toBe(0);

		const unsubscribe = subscribeSupportTicket(ticketCode, (event) => {
			received.push({
				type: event.type,
				ticketCode: event.ticket.ticketCode,
				messageCount: event.ticket.messages.length
			});
		});

		expect(getActiveSupportSubscriberCount(ticketCode)).toBe(1);

		const mockTicket: SupportTicketDetail = {
			id: '00000000-0000-0000-0000-000000000099',
			ticketCode,
			userId: '00000000-0000-0000-0000-000000000001',
			customerName: 'Demo Customer',
			customerEmail: 'customer@demo.test',
			bookingId: null,
			bookingCode: null,
			category: 'payment',
			subject: 'Verifikasi bukti transfer',
			status: 'in_progress',
			priority: 'normal',
			assignedStaffId: null,
			assignedStaffName: null,
			firstClaimedAt: null,
			lastHandledByStaffId: null,
			lastHandledByStaffName: null,
			queuedAt: new Date(),
			pendingTakeoverByStaffId: null,
			pendingTakeoverByStaffName: null,
			pendingTakeoverRequestedAt: null,
			pendingTakeoverReason: null,
			resolvedAt: null,
			closedByRole: null,
			closeReason: null,
			csatRating: null,
			csatComment: null,
			ratedAt: null,
			messageCount: 1,
			lastMessagePreview: 'Halo, bukti transfer Anda sedang kami cek.',
			createdAt: new Date('2026-12-16T05:00:00.000Z'),
			updatedAt: new Date('2026-12-16T05:00:00.000Z'),
			closedAt: null,
			messages: [
				{
					id: 'msg-1',
					ticketId: '00000000-0000-0000-0000-000000000099',
					senderUserId: '00000000-0000-0000-0000-000000000002',
					senderRole: 'staff',
					senderName: 'Demo Staff',
					messageType: 'text',
					body: 'Halo, bukti transfer Anda sedang kami cek.',
					createdAt: new Date('2026-12-16T05:01:00.000Z')
				}
			]
		};

		publishSupportTicketUpdate(mockTicket);
		publishSupportTicketUpdate({ ...mockTicket, ticketCode: 'sup-unit-test-01' });

		expect(received).toHaveLength(2);
		expect(received[0]).toEqual({
			type: 'update',
			ticketCode: 'SUP-UNIT-TEST-01',
			messageCount: 1
		});
		expect(received[1]).toEqual({
			type: 'update',
			ticketCode: 'sup-unit-test-01',
			messageCount: 1
		});

		unsubscribe();
		expect(getActiveSupportSubscriberCount(ticketCode)).toBe(0);
	});

	it('uses shared SupportChatThread and SSE stream endpoint without PgBouncer-unsafe LISTEN', () => {
		const streamRoute = readSrc('src/routes/api/support/[ticketCode]/stream/+server.ts');
		expect(streamRoute).toContain('text/event-stream');
		expect(streamRoute).toContain('subscribeSupportTicket');
		expect(streamRoute).not.toContain('LISTEN ');

		const customerThread = readSrc('src/routes/support/[ticketCode]/+page.svelte');
		const staffThread = readSrc('src/routes/staff/support/[ticketCode]/+page.svelte');
		expect(customerThread).toContain('SupportChatThread');
		expect(staffThread).toContain('SupportChatThread');
	});
});

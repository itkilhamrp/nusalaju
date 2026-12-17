// Copyright (C) 2026 Transport Reservation Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { SupportTicketDetail } from '#lib/domain/support.ts';

export interface SupportStreamEvent {
	type: 'update';
	ticket: SupportTicketDetail;
}

type SupportListener = (event: SupportStreamEvent) => void;

export const MAX_LISTENERS_PER_TICKET = 50;

const listenersByTicketCode = new Map<string, Set<SupportListener>>();

/**
 * Subscribe to real-time updates for a specific support ticket code.
 * Enforces a bounded per-ticket subscriber cap to prevent unbounded memory growth
 * and always removes empty buckets on unsubscribe.
 */
export function subscribeSupportTicket(
	ticketCode: string,
	listener: SupportListener
): () => void {
	const key = ticketCode.trim().toUpperCase();
	let bucket = listenersByTicketCode.get(key);
	if (!bucket) {
		bucket = new Set();
		listenersByTicketCode.set(key, bucket);
	}
	if (bucket.size >= MAX_LISTENERS_PER_TICKET) {
		const oldest = bucket.values().next().value;
		if (oldest) {
			bucket.delete(oldest);
		}
	}
	bucket.add(listener);

	return () => {
		const current = listenersByTicketCode.get(key);
		if (!current) return;
		current.delete(listener);
		if (current.size === 0) {
			listenersByTicketCode.delete(key);
		}
	};
}

/**
 * Broadcast an updated ticket snapshot to all active SSE subscribers on this Node instance.
 * Multi-node Patroni HA consistency is complemented by PgBouncer-safe read-only sync in the SSE route.
 */
export function publishSupportTicketUpdate(ticket: SupportTicketDetail): void {
	const key = ticket.ticketCode.trim().toUpperCase();
	const bucket = listenersByTicketCode.get(key);
	if (!bucket || bucket.size === 0) return;

	const payload: SupportStreamEvent = { type: 'update', ticket };
	for (const listener of [...bucket]) {
		try {
			listener(payload);
		} catch {
			// Isolate individual subscriber write errors
		}
	}
}

export function getActiveSupportSubscriberCount(ticketCode?: string): number {
	if (ticketCode) {
		return listenersByTicketCode.get(ticketCode.trim().toUpperCase())?.size ?? 0;
	}
	let total = 0;
	for (const bucket of listenersByTicketCode.values()) {
		total += bucket.size;
	}
	return total;
}

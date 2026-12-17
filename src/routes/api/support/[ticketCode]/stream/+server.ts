// Copyright (C) 2026 Transport Reservation Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { RequestHandler } from './$types';
import type { SupportTicketDetail } from '#lib/domain/support.ts';
import { isAppError } from '#lib/server/errors.ts';
import { subscribeSupportTicket } from '#lib/server/realtime/support-hub.ts';
import { getAuthorizedSupportTicketService } from '#lib/server/services/support.service.ts';

const encoder = new TextEncoder();
const HEARTBEAT_INTERVAL_MS = 20_000;
const MULTI_NODE_SYNC_INTERVAL_MS = 4_000;

function formatSse(eventName: string, data: unknown): Uint8Array {
	return encoder.encode(`event: ${eventName}\ndata: ${JSON.stringify(data)}\n\n`);
}

function ticketFingerprint(ticket: SupportTicketDetail): string {
	const lastMsgId = ticket.messages[ticket.messages.length - 1]?.id ?? '';
	return [
		ticket.status,
		ticket.assignedStaffId ?? '',
		ticket.lastHandledByStaffId ?? '',
		ticket.queuedAt.toISOString(),
		ticket.pendingTakeoverByStaffId ?? '',
		ticket.pendingTakeoverRequestedAt?.toISOString() ?? '',
		ticket.resolvedAt?.toISOString() ?? '',
		ticket.closedAt?.toISOString() ?? '',
		ticket.csatRating ?? '',
		ticket.updatedAt.toISOString(),
		ticket.messages.length,
		lastMsgId
	].join('|');
}

export const GET: RequestHandler = async ({ locals, params, request }) => {
	const user = locals.user;
	if (!user) {
		return new Response(JSON.stringify({ code: 'UNAUTHORIZED' }), {
			status: 401,
			headers: { 'content-type': 'application/json' }
		});
	}

	let initialTicket: SupportTicketDetail;
	try {
		initialTicket = await getAuthorizedSupportTicketService(params.ticketCode, user);
	} catch (err) {
		if (isAppError(err)) {
			return new Response(JSON.stringify({ code: err.code }), {
				status: err.httpStatus,
				headers: { 'content-type': 'application/json' }
			});
		}
		return new Response(JSON.stringify({ code: 'INTERNAL' }), {
			status: 500,
			headers: { 'content-type': 'application/json' }
		});
	}

	let closed = false;
	let syncInFlight = false;
	let unsubscribe: (() => void) | null = null;
	let heartbeatTimer: ReturnType<typeof setInterval> | null = null;
	let syncTimer: ReturnType<typeof setInterval> | null = null;
	let lastFingerprint = ticketFingerprint(initialTicket);

	const stopSyncTimer = () => {
		if (syncTimer) {
			clearInterval(syncTimer);
			syncTimer = null;
		}
	};

	const cleanup = () => {
		if (closed) return;
		closed = true;
		if (unsubscribe) {
			unsubscribe();
			unsubscribe = null;
		}
		if (heartbeatTimer) {
			clearInterval(heartbeatTimer);
			heartbeatTimer = null;
		}
		stopSyncTimer();
	};

	const stream = new ReadableStream<Uint8Array>({
		start(controller) {
			const safeEnqueue = (chunk: Uint8Array) => {
				if (closed) return;
				try {
					controller.enqueue(chunk);
				} catch {
					cleanup();
				}
			};

			// 1. Send immediate authorized snapshot
			safeEnqueue(formatSse('snapshot', { ticket: initialTicket }));

			// 2. Instant sub-10ms push from in-process event hub (also delivers post-close CSAT rating)
			unsubscribe = subscribeSupportTicket(initialTicket.ticketCode, (event) => {
				const fp = ticketFingerprint(event.ticket);
				if (fp === lastFingerprint) return;
				lastFingerprint = fp;
				safeEnqueue(formatSse('update', { ticket: event.ticket }));
				if (event.ticket.status === 'closed' && event.ticket.csatRating !== null) {
					stopSyncTimer();
				}
			});

			// 3. PgBouncer-safe periodic read-only sync for multi-node Patroni HA consistency
			//    Guarded against overlapping async polls and stopped automatically once ticket is closed + rated.
			const needsPolling = !(
				initialTicket.status === 'closed' && initialTicket.csatRating !== null
			);
			if (needsPolling) {
				syncTimer = setInterval(async () => {
					if (closed || syncInFlight) return;
					syncInFlight = true;
					try {
						const latest = await getAuthorizedSupportTicketService(
							initialTicket.ticketCode,
							user
						);
						const fp = ticketFingerprint(latest);
						if (fp !== lastFingerprint) {
							lastFingerprint = fp;
							safeEnqueue(formatSse('update', { ticket: latest }));
						}
						if (latest.status === 'closed' && latest.csatRating !== null) {
							stopSyncTimer();
						}
					} catch {
						// Transient read error; keep stream alive and retry next tick
					} finally {
						syncInFlight = false;
					}
				}, MULTI_NODE_SYNC_INTERVAL_MS);
			}

			// 4. Keep-alive heartbeat to prevent proxy/load-balancer idle disconnects
			heartbeatTimer = setInterval(() => {
				safeEnqueue(encoder.encode(': ping\n\n'));
			}, HEARTBEAT_INTERVAL_MS);

			request.signal.addEventListener('abort', () => {
				cleanup();
				try {
					controller.close();
				} catch {
					// Already closed
				}
			});
		},
		cancel() {
			cleanup();
		}
	});

	return new Response(stream, {
		headers: {
			'Content-Type': 'text/event-stream; charset=utf-8',
			'Cache-Control': 'no-cache, no-transform',
			Connection: 'keep-alive',
			'X-Accel-Buffering': 'no'
		}
	});
};

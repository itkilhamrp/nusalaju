// Copyright (C) 2026 Transport Reservation Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { SupportClosedByRole, UserRole } from '#lib/domain/types.ts';
import {
	generateSupportTicketCode,
	type SupportCategory,
	type SupportMessage,
	type SupportMessageType,
	type SupportPriority,
	type SupportTicketDetail,
	type SupportTicketStatus,
	type SupportTicketSummary
} from '#lib/domain/support.ts';
import { normalizeLookupCode } from '#lib/domain/codes.ts';
import { getDbWrite, queryReadWithFallback } from '../../db/client.ts';
import { withRetry } from '../../db/retry.ts';
import { AppError } from '../../errors.ts';
import type { SupportRepositoryMethods } from '../types.ts';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row = Record<string, any>;

function mapTicketSummary(row: Row): SupportTicketSummary {
	const createdAt = new Date(row.created_at);
	return {
		id: String(row.id),
		ticketCode: String(row.ticket_code),
		userId: String(row.user_id),
		bookingId: row.booking_id ? String(row.booking_id) : null,
		bookingCode: row.booking_code ? String(row.booking_code) : null,
		category: row.category as SupportCategory,
		subject: String(row.subject),
		status: row.status as SupportTicketStatus,
		priority: row.priority as SupportPriority,
		assignedStaffId: row.assigned_staff_id ? String(row.assigned_staff_id) : null,
		firstClaimedAt: row.first_claimed_at ? new Date(row.first_claimed_at) : null,
		lastHandledByStaffId: row.last_handled_by_staff_id ? String(row.last_handled_by_staff_id) : null,
		lastHandledByStaffName: row.last_handled_by_staff_name
			? String(row.last_handled_by_staff_name)
			: null,
		queuedAt: row.queued_at ? new Date(row.queued_at) : createdAt,
		resolvedAt: row.resolved_at ? new Date(row.resolved_at) : null,
		pendingTakeoverByStaffId: row.pending_takeover_by_staff_id
			? String(row.pending_takeover_by_staff_id)
			: null,
		pendingTakeoverByStaffName: row.pending_takeover_by_staff_name
			? String(row.pending_takeover_by_staff_name)
			: null,
		pendingTakeoverRequestedAt: row.pending_takeover_requested_at
			? new Date(row.pending_takeover_requested_at)
			: null,
		pendingTakeoverReason: row.pending_takeover_reason
			? String(row.pending_takeover_reason)
			: null,
		closedByRole: row.closed_by_role ? (row.closed_by_role as SupportClosedByRole) : null,
		closeReason: row.close_reason ? String(row.close_reason) : null,
		csatRating: row.csat_rating !== null && row.csat_rating !== undefined ? Number(row.csat_rating) : null,
		csatComment: row.csat_comment ? String(row.csat_comment) : null,
		ratedAt: row.rated_at ? new Date(row.rated_at) : null,
		createdAt,
		updatedAt: new Date(row.updated_at),
		closedAt: row.closed_at ? new Date(row.closed_at) : null,
		customerName: String(row.customer_name ?? 'Pelanggan'),
		customerEmail: String(row.customer_email ?? ''),
		assignedStaffName: row.assigned_staff_name ? String(row.assigned_staff_name) : null,
		messageCount: Number(row.message_count ?? 0),
		lastMessagePreview: String(row.last_message_preview ?? '')
	};
}

function mapSupportMessage(row: Row): SupportMessage {
	return {
		id: String(row.id),
		ticketId: String(row.ticket_id),
		senderUserId: String(row.sender_user_id),
		senderName: String(row.sender_name ?? 'Pengguna'),
		senderRole: row.sender_role as UserRole,
		messageType: (row.message_type as SupportMessageType) ?? 'text',
		body: String(row.body),
		createdAt: new Date(row.created_at)
	};
}

export function createPostgresSupportMethods(): SupportRepositoryMethods {
	async function loadDetailById(ticketId: string): Promise<SupportTicketDetail | null> {
		const rw = getDbWrite();
		const [tRow] = await rw<Row[]>`
			SELECT
				st.*,
				u.full_name AS customer_name,
				u.email AS customer_email,
				s.full_name AS assigned_staff_name,
				lh.full_name AS last_handled_by_staff_name,
				ps.full_name AS pending_takeover_by_staff_name,
				(SELECT COUNT(*)::int FROM support_messages sm WHERE sm.ticket_id = st.id) AS message_count,
				COALESCE((SELECT LEFT(sm.body, 140) FROM support_messages sm WHERE sm.ticket_id = st.id ORDER BY sm.created_at DESC LIMIT 1), '') AS last_message_preview
			FROM support_tickets st
			JOIN users u ON u.id = st.user_id
			LEFT JOIN users s ON s.id = st.assigned_staff_id
			LEFT JOIN users lh ON lh.id = st.last_handled_by_staff_id
			LEFT JOIN users ps ON ps.id = st.pending_takeover_by_staff_id
			WHERE st.id = ${ticketId}::uuid
			LIMIT 1
		`;
		if (!tRow) return null;

		const mRows = await rw<Row[]>`
			SELECT sm.*, u.full_name AS sender_name
			FROM support_messages sm
			JOIN users u ON u.id = sm.sender_user_id
			WHERE sm.ticket_id = ${ticketId}::uuid
			ORDER BY sm.created_at ASC
		`;
		return {
			...mapTicketSummary(tRow),
			messages: mRows.map(mapSupportMessage)
		};
	}

	return {
		async createSupportTicket(input) {
			const rw = getDbWrite();
			const ticketCode = generateSupportTicketCode();
			try {
				const ticketId = await rw.begin(async (tx) => {
					const [existing] = await tx<Array<{ ticket_code: string }>>`
						SELECT ticket_code FROM support_tickets
						WHERE user_id = ${input.userId}::uuid AND status <> 'closed'
						LIMIT 1
					`;
					if (existing) {
						throw new AppError('ACTIVE_SUPPORT_TICKET_EXISTS', 409, {
							ticketCode: existing.ticket_code
						});
					}

					const [tRow] = await tx<Array<{ id: string }>>`
						INSERT INTO support_tickets (
							ticket_code, user_id, booking_id, booking_code, category, subject, status, priority, queued_at
						)
						VALUES (
							${ticketCode},
							${input.userId}::uuid,
							${input.bookingId ? tx`${input.bookingId}::uuid` : tx`NULL`},
							${input.bookingCode},
							${input.category},
							${input.subject},
							'open',
							${input.priority ?? 'normal'},
							now()
						)
						RETURNING id::text AS id
					`;
					await tx`
						INSERT INTO support_messages (ticket_id, sender_user_id, sender_role, message_type, body)
						VALUES (${tRow.id}::uuid, ${input.userId}::uuid, 'customer', 'text', ${input.message})
					`;
					return tRow.id;
				});
				const detail = await loadDetailById(ticketId);
				if (!detail) throw new AppError('INTERNAL', 500);
				return detail;
			} catch (err) {
				if (err instanceof AppError) throw err;
				if ((err as { code?: string })?.code === '23505') {
					throw new AppError('ACTIVE_SUPPORT_TICKET_EXISTS', 409);
				}
				throw err;
			}
		},

		async findActiveSupportTicketByUser(userId) {
			const rw = getDbWrite();
			const rows = await rw<Row[]>`
				SELECT
					st.*,
					u.full_name AS customer_name,
					u.email AS customer_email,
					s.full_name AS assigned_staff_name,
					lh.full_name AS last_handled_by_staff_name,
					ps.full_name AS pending_takeover_by_staff_name,
					(SELECT COUNT(*)::int FROM support_messages sm WHERE sm.ticket_id = st.id) AS message_count,
					COALESCE((SELECT LEFT(sm.body, 140) FROM support_messages sm WHERE sm.ticket_id = st.id ORDER BY sm.created_at DESC LIMIT 1), '') AS last_message_preview
				FROM support_tickets st
				JOIN users u ON u.id = st.user_id
				LEFT JOIN users s ON s.id = st.assigned_staff_id
				LEFT JOIN users lh ON lh.id = st.last_handled_by_staff_id
				LEFT JOIN users ps ON ps.id = st.pending_takeover_by_staff_id
				WHERE st.user_id = ${userId}::uuid AND st.status <> 'closed'
				ORDER BY st.updated_at DESC
				LIMIT 1
			`;
			return rows[0] ? mapTicketSummary(rows[0]) : null;
		},

		async expireStaleSupportTickets(input) {
			const rw = getDbWrite();
			const now = input.now ?? new Date();
			const queueCutoff = new Date(now.getTime() - input.queueTimeoutMinutes * 60_000);
			const resolveCutoff = new Date(now.getTime() - input.resolveTimeoutMinutes * 60_000);

			const closedIds = await rw.begin(async (tx) => {
				const ids: string[] = [];

				const queueRows = await tx<Array<{ id: string; user_id: string }>>`
					SELECT id::text AS id, user_id::text AS user_id
					FROM support_tickets
					WHERE status = 'open' AND assigned_staff_id IS NULL AND queued_at <= ${queueCutoff}
					FOR UPDATE SKIP LOCKED
				`;
				for (const row of queueRows) {
					await tx`
						UPDATE support_tickets
						SET
							status = 'closed',
							closed_at = ${now},
							closed_by_role = 'system',
							close_reason = ${input.queueCloseReason},
							pending_takeover_by_staff_id = NULL,
							pending_takeover_requested_at = NULL,
							pending_takeover_reason = NULL,
							updated_at = ${now}
						WHERE id = ${row.id}::uuid
					`;
					await tx`
						INSERT INTO support_messages (ticket_id, sender_user_id, sender_role, message_type, body)
						VALUES (${row.id}::uuid, ${row.user_id}::uuid, 'customer', 'system', ${input.queueSystemMessage})
					`;
					ids.push(row.id);
				}

				const resolveRows = await tx<
					Array<{ id: string; user_id: string; assigned_staff_id: string | null }>
				>`
					SELECT id::text AS id, user_id::text AS user_id, assigned_staff_id::text AS assigned_staff_id
					FROM support_tickets
					WHERE status = 'resolved' AND resolved_at IS NOT NULL AND resolved_at <= ${resolveCutoff}
					FOR UPDATE SKIP LOCKED
				`;
				for (const row of resolveRows) {
					const actorId = row.assigned_staff_id ?? row.user_id;
					const actorRole: UserRole = row.assigned_staff_id ? 'staff' : 'customer';
					await tx`
						UPDATE support_tickets
						SET
							status = 'closed',
							closed_at = ${now},
							closed_by_role = 'system',
							close_reason = ${input.resolveCloseReason},
							pending_takeover_by_staff_id = NULL,
							pending_takeover_requested_at = NULL,
							pending_takeover_reason = NULL,
							updated_at = ${now}
						WHERE id = ${row.id}::uuid
					`;
					await tx`
						INSERT INTO support_messages (ticket_id, sender_user_id, sender_role, message_type, body)
						VALUES (${row.id}::uuid, ${actorId}::uuid, ${actorRole}, 'system', ${input.resolveSystemMessage})
					`;
					ids.push(row.id);
				}

				return ids;
			});

			const details: SupportTicketDetail[] = [];
			for (const id of closedIds) {
				const d = await loadDetailById(id);
				if (d) details.push(d);
			}
			return details;
		},

		async listUserSupportTickets(userId, status, page, pageSize) {
			const rw = getDbWrite();
			const rows = await rw<Row[]>`
				SELECT
					st.*,
					u.full_name AS customer_name,
					u.email AS customer_email,
					s.full_name AS assigned_staff_name,
					lh.full_name AS last_handled_by_staff_name,
					ps.full_name AS pending_takeover_by_staff_name,
					(SELECT COUNT(*)::int FROM support_messages sm WHERE sm.ticket_id = st.id) AS message_count,
					COALESCE((SELECT LEFT(sm.body, 140) FROM support_messages sm WHERE sm.ticket_id = st.id ORDER BY sm.created_at DESC LIMIT 1), '') AS last_message_preview
				FROM support_tickets st
				JOIN users u ON u.id = st.user_id
				LEFT JOIN users s ON s.id = st.assigned_staff_id
				LEFT JOIN users lh ON lh.id = st.last_handled_by_staff_id
				LEFT JOIN users ps ON ps.id = st.pending_takeover_by_staff_id
				WHERE st.user_id = ${userId}::uuid
					${status ? rw`AND st.status = ${status}` : rw``}
				ORDER BY st.updated_at DESC
			`;
			const total = rows.length;
			const totalPages = Math.max(1, Math.ceil(total / pageSize));
			const safePage = Math.max(1, Math.min(page, totalPages));
			const slice = rows.slice((safePage - 1) * pageSize, safePage * pageSize);
			return { items: slice.map(mapTicketSummary), page: safePage, pageSize, total, totalPages };
		},

		async listStaffSupportTickets(filter) {
			return queryReadWithFallback(async (sql) => {
				const q = filter.query?.trim() ?? '';
				const like = `%${q}%`;
				const rows = await sql<Row[]>`
					SELECT
						st.*,
						u.full_name AS customer_name,
						u.email AS customer_email,
						s.full_name AS assigned_staff_name,
						lh.full_name AS last_handled_by_staff_name,
						ps.full_name AS pending_takeover_by_staff_name,
						(SELECT COUNT(*)::int FROM support_messages sm WHERE sm.ticket_id = st.id) AS message_count,
						COALESCE((SELECT LEFT(sm.body, 140) FROM support_messages sm WHERE sm.ticket_id = st.id ORDER BY sm.created_at DESC LIMIT 1), '') AS last_message_preview
					FROM support_tickets st
					JOIN users u ON u.id = st.user_id
					LEFT JOIN users s ON s.id = st.assigned_staff_id
					LEFT JOIN users lh ON lh.id = st.last_handled_by_staff_id
					LEFT JOIN users ps ON ps.id = st.pending_takeover_by_staff_id
					WHERE 1=1
						${filter.status ? sql`AND st.status = ${filter.status}` : sql``}
						${filter.category ? sql`AND st.category = ${filter.category}` : sql``}
						${filter.assignee === 'unassigned' ? sql`AND st.assigned_staff_id IS NULL AND st.status <> 'closed'` : sql``}
						${filter.assignee === 'mine' && filter.viewerUserId ? sql`AND st.assigned_staff_id = ${filter.viewerUserId}::uuid` : sql``}
						${filter.assignee === 'others' && filter.viewerUserId ? sql`AND st.assigned_staff_id IS NOT NULL AND st.assigned_staff_id <> ${filter.viewerUserId}::uuid` : sql``}
						${q ? sql`AND (st.ticket_code ILIKE ${like} OR COALESCE(st.booking_code, '') ILIKE ${like} OR st.subject ILIKE ${like} OR u.full_name ILIKE ${like} OR u.email ILIKE ${like})` : sql``}
					ORDER BY
						CASE st.status WHEN 'open' THEN 0 WHEN 'in_progress' THEN 1 WHEN 'resolved' THEN 2 ELSE 3 END ASC,
						st.updated_at DESC
				`;
				const total = rows.length;
				const totalPages = Math.max(1, Math.ceil(total / filter.pageSize));
				const safePage = Math.max(1, Math.min(filter.page, totalPages));
				const slice = rows.slice((safePage - 1) * filter.pageSize, safePage * filter.pageSize);
				return {
					items: slice.map(mapTicketSummary),
					page: safePage,
					pageSize: filter.pageSize,
					total,
					totalPages
				};
			});
		},

		async getSupportTicketByCode(ticketCode) {
			const rw = getDbWrite();
			const norm = normalizeLookupCode(ticketCode);
			const rows = await withRetry(
				() => rw<Array<{ id: string }>>`SELECT id::text AS id FROM support_tickets WHERE ticket_code = ${norm} LIMIT 1`
			);
			if (!rows[0]) return null;
			return loadDetailById(rows[0].id);
		},

		async addSupportMessage(input) {
			const rw = getDbWrite();
			await rw.begin(async (tx) => {
				const [tRow] = await tx<Row[]>`SELECT id, status, assigned_staff_id FROM support_tickets WHERE id = ${input.ticketId}::uuid FOR UPDATE`;
				if (!tRow) throw new AppError('NOT_FOUND', 404);
				if (tRow.status === 'closed') throw new AppError('TICKET_CLOSED', 409);

				await tx`
					INSERT INTO support_messages (ticket_id, sender_user_id, sender_role, message_type, body)
					VALUES (${input.ticketId}::uuid, ${input.senderUserId}::uuid, ${input.senderRole}, ${input.messageType ?? 'text'}, ${input.body})
				`;

				if (input.senderRole === 'customer' && tRow.status === 'resolved') {
					const nextStatus = tRow.assigned_staff_id ? 'in_progress' : 'open';
					await tx`
						UPDATE support_tickets
						SET
							status = ${nextStatus},
							resolved_at = NULL,
							queued_at = CASE WHEN ${nextStatus} = 'open' THEN now() ELSE queued_at END,
							updated_at = now()
						WHERE id = ${input.ticketId}::uuid
					`;
				} else {
					await tx`UPDATE support_tickets SET updated_at = now() WHERE id = ${input.ticketId}::uuid`;
				}
			});
			const detail = await loadDetailById(input.ticketId);
			if (!detail) throw new AppError('NOT_FOUND', 404);
			return detail;
		},

		async claimSupportTicket(ticketId, staffUserId, systemMessage) {
			const rw = getDbWrite();
			await rw.begin(async (tx) => {
				const [tRow] = await tx<Row[]>`SELECT id, status, assigned_staff_id FROM support_tickets WHERE id = ${ticketId}::uuid FOR UPDATE`;
				if (!tRow) throw new AppError('NOT_FOUND', 404);
				if (tRow.status === 'closed') throw new AppError('TICKET_CLOSED', 409);
				if (tRow.assigned_staff_id && String(tRow.assigned_staff_id) !== staffUserId) {
					throw new AppError('TICKET_ALREADY_CLAIMED', 409);
				}
				await tx`
					UPDATE support_tickets
					SET
						assigned_staff_id = ${staffUserId}::uuid,
						last_handled_by_staff_id = ${staffUserId}::uuid,
						first_claimed_at = COALESCE(first_claimed_at, now()),
						status = 'in_progress',
						resolved_at = NULL,
						pending_takeover_by_staff_id = NULL,
						pending_takeover_requested_at = NULL,
						pending_takeover_reason = NULL,
						updated_at = now()
					WHERE id = ${ticketId}::uuid
				`;
				await tx`
					INSERT INTO support_messages (ticket_id, sender_user_id, sender_role, message_type, body)
					VALUES (${ticketId}::uuid, ${staffUserId}::uuid, 'staff', 'system', ${systemMessage})
				`;
			});
			const detail = await loadDetailById(ticketId);
			if (!detail) throw new AppError('NOT_FOUND', 404);
			return detail;
		},

		async takeoverSupportTicket(ticketId, newStaffUserId, systemMessage) {
			const rw = getDbWrite();
			await rw.begin(async (tx) => {
				const [tRow] = await tx<Row[]>`SELECT id, status FROM support_tickets WHERE id = ${ticketId}::uuid FOR UPDATE`;
				if (!tRow) throw new AppError('NOT_FOUND', 404);
				if (tRow.status === 'closed') throw new AppError('TICKET_CLOSED', 409);
				const nextStatus = tRow.status === 'open' ? 'in_progress' : tRow.status;
				await tx`
					UPDATE support_tickets
					SET
						assigned_staff_id = ${newStaffUserId}::uuid,
						last_handled_by_staff_id = ${newStaffUserId}::uuid,
						first_claimed_at = COALESCE(first_claimed_at, now()),
						status = ${nextStatus},
						pending_takeover_by_staff_id = NULL,
						pending_takeover_requested_at = NULL,
						pending_takeover_reason = NULL,
						updated_at = now()
					WHERE id = ${ticketId}::uuid
				`;
				await tx`
					INSERT INTO support_messages (ticket_id, sender_user_id, sender_role, message_type, body)
					VALUES (${ticketId}::uuid, ${newStaffUserId}::uuid, 'staff', 'system', ${systemMessage})
				`;
			});
			const detail = await loadDetailById(ticketId);
			if (!detail) throw new AppError('NOT_FOUND', 404);
			return detail;
		},

		async requestSupportTicketTakeover(ticketId, requesterStaffId, reason) {
			const rw = getDbWrite();
			await rw.begin(async (tx) => {
				const [tRow] = await tx<Row[]>`
					SELECT id, status, assigned_staff_id, pending_takeover_by_staff_id
					FROM support_tickets
					WHERE id = ${ticketId}::uuid
					FOR UPDATE
				`;
				if (!tRow) throw new AppError('NOT_FOUND', 404);
				if (tRow.status === 'closed') throw new AppError('TICKET_CLOSED', 409);
				if (!tRow.assigned_staff_id) throw new AppError('TICKET_NOT_CLAIMED', 409);
				if (String(tRow.assigned_staff_id) === requesterStaffId) return;
				if (
					tRow.pending_takeover_by_staff_id &&
					String(tRow.pending_takeover_by_staff_id) !== requesterStaffId
				) {
					throw new AppError('TAKEOVER_REQUEST_PENDING', 409);
				}
				await tx`
					UPDATE support_tickets
					SET
						pending_takeover_by_staff_id = ${requesterStaffId}::uuid,
						pending_takeover_requested_at = now(),
						pending_takeover_reason = ${reason?.trim() || null},
						updated_at = now()
					WHERE id = ${ticketId}::uuid
				`;
			});
			const detail = await loadDetailById(ticketId);
			if (!detail) throw new AppError('NOT_FOUND', 404);
			return detail;
		},

		async approveSupportTicketTakeover(ticketId, ownerStaffId, systemMessage) {
			const rw = getDbWrite();
			await rw.begin(async (tx) => {
				const [tRow] = await tx<Row[]>`
					SELECT id, status, assigned_staff_id, pending_takeover_by_staff_id
					FROM support_tickets
					WHERE id = ${ticketId}::uuid
					FOR UPDATE
				`;
				if (!tRow) throw new AppError('NOT_FOUND', 404);
				if (tRow.status === 'closed') throw new AppError('TICKET_CLOSED', 409);
				if (String(tRow.assigned_staff_id ?? '') !== ownerStaffId) {
					throw new AppError('TICKET_ASSIGNED_TO_OTHER', 409);
				}
				if (!tRow.pending_takeover_by_staff_id) {
					throw new AppError('TAKEOVER_REQUEST_NOT_FOUND', 409);
				}
				const newOwnerId = String(tRow.pending_takeover_by_staff_id);
				const nextStatus = tRow.status === 'open' ? 'in_progress' : tRow.status;
				await tx`
					UPDATE support_tickets
					SET
						assigned_staff_id = ${newOwnerId}::uuid,
						last_handled_by_staff_id = ${newOwnerId}::uuid,
						first_claimed_at = COALESCE(first_claimed_at, now()),
						status = ${nextStatus},
						pending_takeover_by_staff_id = NULL,
						pending_takeover_requested_at = NULL,
						pending_takeover_reason = NULL,
						updated_at = now()
					WHERE id = ${ticketId}::uuid
				`;
				await tx`
					INSERT INTO support_messages (ticket_id, sender_user_id, sender_role, message_type, body)
					VALUES (${ticketId}::uuid, ${newOwnerId}::uuid, 'staff', 'system', ${systemMessage})
				`;
			});
			const detail = await loadDetailById(ticketId);
			if (!detail) throw new AppError('NOT_FOUND', 404);
			return detail;
		},

		async rejectSupportTicketTakeover(ticketId, ownerStaffId) {
			const rw = getDbWrite();
			await rw.begin(async (tx) => {
				const [tRow] = await tx<Row[]>`
					SELECT id, status, assigned_staff_id, pending_takeover_by_staff_id
					FROM support_tickets
					WHERE id = ${ticketId}::uuid
					FOR UPDATE
				`;
				if (!tRow) throw new AppError('NOT_FOUND', 404);
				if (tRow.status === 'closed') throw new AppError('TICKET_CLOSED', 409);
				if (String(tRow.assigned_staff_id ?? '') !== ownerStaffId) {
					throw new AppError('TICKET_ASSIGNED_TO_OTHER', 409);
				}
				if (!tRow.pending_takeover_by_staff_id) {
					throw new AppError('TAKEOVER_REQUEST_NOT_FOUND', 409);
				}
				await tx`
					UPDATE support_tickets
					SET
						pending_takeover_by_staff_id = NULL,
						pending_takeover_requested_at = NULL,
						pending_takeover_reason = NULL,
						updated_at = now()
					WHERE id = ${ticketId}::uuid
				`;
			});
			const detail = await loadDetailById(ticketId);
			if (!detail) throw new AppError('NOT_FOUND', 404);
			return detail;
		},

		async cancelSupportTicketTakeover(ticketId, requesterStaffId) {
			const rw = getDbWrite();
			await rw.begin(async (tx) => {
				const [tRow] = await tx<Row[]>`
					SELECT id, pending_takeover_by_staff_id
					FROM support_tickets
					WHERE id = ${ticketId}::uuid
					FOR UPDATE
				`;
				if (!tRow) throw new AppError('NOT_FOUND', 404);
				if (String(tRow.pending_takeover_by_staff_id ?? '') !== requesterStaffId) {
					throw new AppError('TAKEOVER_REQUEST_NOT_FOUND', 409);
				}
				await tx`
					UPDATE support_tickets
					SET
						pending_takeover_by_staff_id = NULL,
						pending_takeover_requested_at = NULL,
						pending_takeover_reason = NULL,
						updated_at = now()
					WHERE id = ${ticketId}::uuid
				`;
			});
			const detail = await loadDetailById(ticketId);
			if (!detail) throw new AppError('NOT_FOUND', 404);
			return detail;
		},

		async releaseSupportTicket(ticketId, actorUserId, systemMessage) {
			const rw = getDbWrite();
			await rw.begin(async (tx) => {
				const [tRow] = await tx<Row[]>`
					SELECT id, status, assigned_staff_id
					FROM support_tickets
					WHERE id = ${ticketId}::uuid
					FOR UPDATE
				`;
				if (!tRow) throw new AppError('NOT_FOUND', 404);
				if (tRow.status === 'closed') throw new AppError('TICKET_CLOSED', 409);
				// Idempotent: already unassigned in queue
				if (!tRow.assigned_staff_id) return;
				await tx`
					UPDATE support_tickets
					SET
						last_handled_by_staff_id = COALESCE(assigned_staff_id, last_handled_by_staff_id),
						assigned_staff_id = NULL,
						status = 'open',
						resolved_at = NULL,
						queued_at = now(),
						pending_takeover_by_staff_id = NULL,
						pending_takeover_requested_at = NULL,
						pending_takeover_reason = NULL,
						updated_at = now()
					WHERE id = ${ticketId}::uuid
				`;
				await tx`
					INSERT INTO support_messages (ticket_id, sender_user_id, sender_role, message_type, body)
					VALUES (${ticketId}::uuid, ${actorUserId}::uuid, 'staff', 'system', ${systemMessage})
				`;
			});
			const detail = await loadDetailById(ticketId);
			if (!detail) throw new AppError('NOT_FOUND', 404);
			return detail;
		},

		async resolveSupportTicket(ticketId, actorUserId, systemMessage) {
			const rw = getDbWrite();
			await rw.begin(async (tx) => {
				const [tRow] = await tx<Row[]>`SELECT id, status FROM support_tickets WHERE id = ${ticketId}::uuid FOR UPDATE`;
				if (!tRow) throw new AppError('NOT_FOUND', 404);
				if (tRow.status === 'closed') throw new AppError('TICKET_CLOSED', 409);
				await tx`
					UPDATE support_tickets
					SET
						status = 'resolved',
						resolved_at = now(),
						pending_takeover_by_staff_id = NULL,
						pending_takeover_requested_at = NULL,
						pending_takeover_reason = NULL,
						updated_at = now()
					WHERE id = ${ticketId}::uuid
				`;
				await tx`
					INSERT INTO support_messages (ticket_id, sender_user_id, sender_role, message_type, body)
					VALUES (${ticketId}::uuid, ${actorUserId}::uuid, 'staff', 'system', ${systemMessage})
				`;
			});
			const detail = await loadDetailById(ticketId);
			if (!detail) throw new AppError('NOT_FOUND', 404);
			return detail;
		},

		async reopenSupportTicket(ticketId, actorUserId, systemMessage) {
			const rw = getDbWrite();
			await rw.begin(async (tx) => {
				const [tRow] = await tx<Row[]>`SELECT id, status, assigned_staff_id FROM support_tickets WHERE id = ${ticketId}::uuid FOR UPDATE`;
				if (!tRow) throw new AppError('NOT_FOUND', 404);
				if (tRow.status === 'closed') throw new AppError('TICKET_CLOSED', 409);
				const nextStatus = tRow.assigned_staff_id ? 'in_progress' : 'open';
				await tx`
					UPDATE support_tickets
					SET status = ${nextStatus}, resolved_at = NULL, updated_at = now()
					WHERE id = ${ticketId}::uuid
				`;
				await tx`
					INSERT INTO support_messages (ticket_id, sender_user_id, sender_role, message_type, body)
					VALUES (${ticketId}::uuid, ${actorUserId}::uuid, 'customer', 'system', ${systemMessage})
				`;
			});
			const detail = await loadDetailById(ticketId);
			if (!detail) throw new AppError('NOT_FOUND', 404);
			return detail;
		},

		async closeSupportTicket(input) {
			const rw = getDbWrite();
			await rw.begin(async (tx) => {
				const [tRow] = await tx<Row[]>`SELECT id, status FROM support_tickets WHERE id = ${input.ticketId}::uuid FOR UPDATE`;
				if (!tRow) throw new AppError('NOT_FOUND', 404);
				if (tRow.status === 'closed') return;
				const msgRole: UserRole = input.actorRole === 'system' ? 'staff' : input.actorRole;
				await tx`
					UPDATE support_tickets
					SET
						status = 'closed',
						closed_at = now(),
						closed_by_role = ${input.actorRole},
						close_reason = ${input.closeReason},
						pending_takeover_by_staff_id = NULL,
						pending_takeover_requested_at = NULL,
						pending_takeover_reason = NULL,
						updated_at = now()
					WHERE id = ${input.ticketId}::uuid
				`;
				await tx`
					INSERT INTO support_messages (ticket_id, sender_user_id, sender_role, message_type, body)
					VALUES (${input.ticketId}::uuid, ${input.actorUserId}::uuid, ${msgRole}, 'system', ${input.systemMessage})
				`;
			});
			const detail = await loadDetailById(input.ticketId);
			if (!detail) throw new AppError('NOT_FOUND', 404);
			return detail;
		},

		async rateSupportTicket(input) {
			const rw = getDbWrite();
			await rw.begin(async (tx) => {
				const [tRow] = await tx<Row[]>`SELECT id, csat_rating FROM support_tickets WHERE id = ${input.ticketId}::uuid FOR UPDATE`;
				if (!tRow) throw new AppError('NOT_FOUND', 404);
				if (tRow.csat_rating !== null && tRow.csat_rating !== undefined) {
					throw new AppError('TICKET_ALREADY_RATED', 409);
				}
				await tx`
					UPDATE support_tickets
					SET csat_rating = ${input.rating}, csat_comment = ${input.comment}, rated_at = now(), updated_at = now()
					WHERE id = ${input.ticketId}::uuid
				`;
				await tx`
					INSERT INTO support_messages (ticket_id, sender_user_id, sender_role, message_type, body)
					VALUES (${input.ticketId}::uuid, ${input.customerUserId}::uuid, 'customer', 'system', ${input.systemMessage})
				`;
			});
			const detail = await loadDetailById(input.ticketId);
			if (!detail) throw new AppError('NOT_FOUND', 404);
			return detail;
		},

		async updateSupportTicketStatus(ticketId, status, assignedStaffId) {
			const rw = getDbWrite();
			const updated = await rw<Array<{ id: string }>>`
				UPDATE support_tickets
				SET
					status = ${status},
					updated_at = now(),
					resolved_at = ${status === 'resolved' ? rw`now()` : status === 'closed' ? rw`resolved_at` : rw`NULL`},
					closed_at = ${status === 'closed' ? rw`now()` : rw`NULL`}
					${assignedStaffId !== undefined ? rw`, assigned_staff_id = ${assignedStaffId}::uuid` : rw``}
					${assignedStaffId ? rw`, last_handled_by_staff_id = ${assignedStaffId}::uuid, first_claimed_at = COALESCE(first_claimed_at, now())` : rw``}
					${assignedStaffId === null && status === 'open' ? rw`, queued_at = now()` : rw``}
				WHERE id = ${ticketId}::uuid
				RETURNING id::text AS id
			`;
			if (!updated[0]) throw new AppError('NOT_FOUND', 404);
			const detail = await loadDetailById(ticketId);
			if (!detail) throw new AppError('NOT_FOUND', 404);
			return detail;
		},

		async countOpenSupportTickets() {
			return queryReadWithFallback(async (sql) => {
				const [row] = await sql<Array<{ cnt: number }>>`
					SELECT COUNT(*)::int AS cnt FROM support_tickets WHERE status IN ('open', 'in_progress')
				`;
				return Number(row?.cnt ?? 0);
			});
		}
	};
}

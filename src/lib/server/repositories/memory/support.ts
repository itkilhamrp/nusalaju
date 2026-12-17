// Copyright (C) 2026 Transport Reservation Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { randomUUID } from 'node:crypto';
import type { PaginatedResult } from '#lib/domain/types.ts';
import {
	generateSupportTicketCode,
	type SupportCategory,
	type SupportMessage,
	type SupportPriority,
	type SupportTicket,
	type SupportTicketDetail,
	type SupportTicketStatus,
	type SupportTicketSummary
} from '#lib/domain/support.ts';
import { isQueueExpired, isResolveExpired } from '#lib/domain/support-lifecycle.ts';
import { normalizeLookupCode } from '#lib/domain/codes.ts';
import { AppError } from '../../errors.ts';
import type { MemoryStore } from './seed.ts';
import type { SupportRepositoryMethods } from '../types.ts';

function paginate<T>(items: T[], page: number, pageSize: number): PaginatedResult<T> {
	const total = items.length;
	const totalPages = Math.max(1, Math.ceil(total / pageSize));
	const safePage = Math.max(1, Math.min(page, totalPages));
	const start = (safePage - 1) * pageSize;
	return {
		items: items.slice(start, start + pageSize),
		page: safePage,
		pageSize,
		total,
		totalPages
	};
}

export function createMemorySupportMethods(store: MemoryStore): SupportRepositoryMethods {
	function uniqueSupportTicketCode(): string {
		for (let i = 0; i < 20; i++) {
			const code = generateSupportTicketCode();
			let exists = false;
			for (const t of store.supportTickets.values()) {
				if (t.ticketCode === code) {
					exists = true;
					break;
				}
			}
			if (!exists) return code;
		}
		return generateSupportTicketCode();
	}

	function clearPendingTakeover(ticket: SupportTicket) {
		ticket.pendingTakeoverByStaffId = null;
		ticket.pendingTakeoverRequestedAt = null;
		ticket.pendingTakeoverReason = null;
	}

	function pushSystemEvent(ticket: SupportTicket, actorUserId: string, body: string, now: Date) {
		const actor = store.users.get(actorUserId);
		store.supportMessages.push({
			id: randomUUID(),
			ticketId: ticket.id,
			senderUserId: actorUserId,
			senderName: actor?.fullName ?? 'Sistem',
			senderRole: actor?.role ?? 'staff',
			messageType: 'system',
			body,
			createdAt: now
		});
	}

	function buildSummary(ticket: SupportTicket): SupportTicketSummary {
		const customer = store.users.get(ticket.userId);
		const staff = ticket.assignedStaffId ? store.users.get(ticket.assignedStaffId) : null;
		const lastHandler = ticket.lastHandledByStaffId
			? store.users.get(ticket.lastHandledByStaffId)
			: null;
		const pendingStaff = ticket.pendingTakeoverByStaffId
			? store.users.get(ticket.pendingTakeoverByStaffId)
			: null;
		const msgs = store.supportMessages
			.filter((m) => m.ticketId === ticket.id)
			.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
		const lastMsg = msgs[msgs.length - 1];
		return {
			...ticket,
			customerName: customer?.fullName ?? 'Pelanggan',
			customerEmail: customer?.email ?? '',
			assignedStaffName: staff?.fullName ?? null,
			lastHandledByStaffName: lastHandler?.fullName ?? null,
			pendingTakeoverByStaffName: pendingStaff?.fullName ?? null,
			messageCount: msgs.length,
			lastMessagePreview: lastMsg ? lastMsg.body.slice(0, 140) : ''
		};
	}

	function buildDetail(ticket: SupportTicket): SupportTicketDetail {
		const summary = buildSummary(ticket);
		const messages: SupportMessage[] = store.supportMessages
			.filter((m) => m.ticketId === ticket.id)
			.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
			.map((m) => {
				const sender = store.users.get(m.senderUserId);
				return {
					...m,
					messageType: m.messageType ?? 'text',
					senderName: sender?.fullName ?? m.senderName
				};
			});
		return { ...summary, messages };
	}

	return {
		async createSupportTicket(input) {
			for (const existing of store.supportTickets.values()) {
				if (existing.userId === input.userId && existing.status !== 'closed') {
					throw new AppError('ACTIVE_SUPPORT_TICKET_EXISTS', 409, {
						ticketCode: existing.ticketCode
					});
				}
			}

			const now = new Date();
			const ticket: SupportTicket = {
				id: randomUUID(),
				ticketCode: uniqueSupportTicketCode(),
				userId: input.userId,
				bookingId: input.bookingId,
				bookingCode: input.bookingCode,
				category: input.category as SupportCategory,
				subject: input.subject,
				status: 'open',
				priority: (input.priority ?? 'normal') as SupportPriority,
				assignedStaffId: null,
				firstClaimedAt: null,
				lastHandledByStaffId: null,
				queuedAt: now,
				resolvedAt: null,
				pendingTakeoverByStaffId: null,
				pendingTakeoverRequestedAt: null,
				pendingTakeoverReason: null,
				closedByRole: null,
				closeReason: null,
				csatRating: null,
				csatComment: null,
				ratedAt: null,
				createdAt: now,
				updatedAt: now,
				closedAt: null
			};
			store.supportTickets.set(ticket.id, ticket);

			const sender = store.users.get(input.userId);
			store.supportMessages.push({
				id: randomUUID(),
				ticketId: ticket.id,
				senderUserId: input.userId,
				senderName: sender?.fullName ?? 'Pelanggan',
				senderRole: sender?.role ?? 'customer',
				messageType: 'text',
				body: input.message,
				createdAt: now
			});

			return buildDetail(ticket);
		},

		async findActiveSupportTicketByUser(userId) {
			const active = [...store.supportTickets.values()]
				.filter((t) => t.userId === userId && t.status !== 'closed')
				.sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime())[0];
			return active ? buildSummary(active) : null;
		},

		async expireStaleSupportTickets(input) {
			const now = input.now ?? new Date();
			const closedDetails: SupportTicketDetail[] = [];

			for (const ticket of store.supportTickets.values()) {
				if (ticket.status === 'closed') continue;

				if (isQueueExpired(ticket, input.queueTimeoutMinutes, now)) {
					ticket.status = 'closed';
					ticket.closedAt = now;
					ticket.closedByRole = 'system';
					ticket.closeReason = input.queueCloseReason;
					ticket.updatedAt = now;
					clearPendingTakeover(ticket);
					pushSystemEvent(ticket, ticket.userId, input.queueSystemMessage, now);
					closedDetails.push(buildDetail(ticket));
				} else if (isResolveExpired(ticket, input.resolveTimeoutMinutes, now)) {
					ticket.status = 'closed';
					ticket.closedAt = now;
					ticket.closedByRole = 'system';
					ticket.closeReason = input.resolveCloseReason;
					ticket.updatedAt = now;
					clearPendingTakeover(ticket);
					pushSystemEvent(
						ticket,
						ticket.assignedStaffId ?? ticket.userId,
						input.resolveSystemMessage,
						now
					);
					closedDetails.push(buildDetail(ticket));
				}
			}

			return closedDetails;
		},

		async listUserSupportTickets(userId, status, page, pageSize) {
			const list = [...store.supportTickets.values()]
				.filter((t) => t.userId === userId && (!status || t.status === status))
				.sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime())
				.map(buildSummary);
			return paginate(list, page, pageSize);
		},

		async listStaffSupportTickets(filter) {
			const q = filter.query?.trim().toLowerCase() ?? '';
			const list = [...store.supportTickets.values()]
				.filter((t) => {
					if (filter.status && t.status !== filter.status) return false;
					if (filter.category && t.category !== filter.category) return false;
					if (filter.assignee === 'unassigned') {
						if (t.assignedStaffId !== null || t.status === 'closed') return false;
					} else if (filter.assignee === 'mine' && filter.viewerUserId) {
						if (t.assignedStaffId !== filter.viewerUserId) return false;
					} else if (filter.assignee === 'others' && filter.viewerUserId) {
						if (!t.assignedStaffId || t.assignedStaffId === filter.viewerUserId) return false;
					}
					if (q) {
						const customer = store.users.get(t.userId);
						const match =
							t.ticketCode.toLowerCase().includes(q) ||
							(t.bookingCode?.toLowerCase().includes(q) ?? false) ||
							t.subject.toLowerCase().includes(q) ||
							(customer?.fullName.toLowerCase().includes(q) ?? false) ||
							(customer?.email.toLowerCase().includes(q) ?? false);
						if (!match) return false;
					}
					return true;
				})
				.sort((a, b) => {
					const openRank = (s: SupportTicketStatus) =>
						s === 'open' ? 0 : s === 'in_progress' ? 1 : s === 'resolved' ? 2 : 3;
					return (
						openRank(a.status) - openRank(b.status) ||
						b.updatedAt.getTime() - a.updatedAt.getTime()
					);
				})
				.map(buildSummary);
			return paginate(list, filter.page, filter.pageSize);
		},

		async getSupportTicketByCode(ticketCode) {
			const norm = normalizeLookupCode(ticketCode);
			for (const t of store.supportTickets.values()) {
				if (t.ticketCode === norm) return buildDetail(t);
			}
			return null;
		},

		async addSupportMessage(input) {
			const ticket = store.supportTickets.get(input.ticketId);
			if (!ticket) throw new AppError('NOT_FOUND', 404);
			if (ticket.status === 'closed') throw new AppError('TICKET_CLOSED', 409);

			const now = new Date();
			const sender = store.users.get(input.senderUserId);
			store.supportMessages.push({
				id: randomUUID(),
				ticketId: ticket.id,
				senderUserId: input.senderUserId,
				senderName: sender?.fullName ?? (input.senderRole === 'customer' ? 'Pelanggan' : 'Petugas CS'),
				senderRole: input.senderRole,
				messageType: input.messageType ?? 'text',
				body: input.body,
				createdAt: now
			});
			ticket.updatedAt = now;
			if (input.senderRole === 'customer' && ticket.status === 'resolved') {
				const nextStatus = ticket.assignedStaffId ? 'in_progress' : 'open';
				ticket.status = nextStatus;
				ticket.resolvedAt = null;
				if (nextStatus === 'open') {
					ticket.queuedAt = now;
				}
			}
			return buildDetail(ticket);
		},

		async claimSupportTicket(ticketId, staffUserId, systemMessage) {
			const ticket = store.supportTickets.get(ticketId);
			if (!ticket) throw new AppError('NOT_FOUND', 404);
			if (ticket.status === 'closed') throw new AppError('TICKET_CLOSED', 409);
			if (ticket.assignedStaffId && ticket.assignedStaffId !== staffUserId) {
				throw new AppError('TICKET_ALREADY_CLAIMED', 409);
			}
			const now = new Date();
			ticket.assignedStaffId = staffUserId;
			ticket.lastHandledByStaffId = staffUserId;
			if (!ticket.firstClaimedAt) {
				ticket.firstClaimedAt = now;
			}
			ticket.status = 'in_progress';
			ticket.resolvedAt = null;
			clearPendingTakeover(ticket);
			ticket.updatedAt = now;
			pushSystemEvent(ticket, staffUserId, systemMessage, now);
			return buildDetail(ticket);
		},

		async takeoverSupportTicket(ticketId, newStaffUserId, systemMessage) {
			const ticket = store.supportTickets.get(ticketId);
			if (!ticket) throw new AppError('NOT_FOUND', 404);
			if (ticket.status === 'closed') throw new AppError('TICKET_CLOSED', 409);
			const now = new Date();
			ticket.assignedStaffId = newStaffUserId;
			ticket.lastHandledByStaffId = newStaffUserId;
			if (!ticket.firstClaimedAt) {
				ticket.firstClaimedAt = now;
			}
			if (ticket.status === 'open') ticket.status = 'in_progress';
			clearPendingTakeover(ticket);
			ticket.updatedAt = now;
			pushSystemEvent(ticket, newStaffUserId, systemMessage, now);
			return buildDetail(ticket);
		},

		async requestSupportTicketTakeover(ticketId, requesterStaffId, reason) {
			const ticket = store.supportTickets.get(ticketId);
			if (!ticket) throw new AppError('NOT_FOUND', 404);
			if (ticket.status === 'closed') throw new AppError('TICKET_CLOSED', 409);
			if (!ticket.assignedStaffId) throw new AppError('TICKET_NOT_CLAIMED', 409);
			if (ticket.assignedStaffId === requesterStaffId) {
				return buildDetail(ticket);
			}
			if (
				ticket.pendingTakeoverByStaffId &&
				ticket.pendingTakeoverByStaffId !== requesterStaffId
			) {
				throw new AppError('TAKEOVER_REQUEST_PENDING', 409);
			}
			const now = new Date();
			ticket.pendingTakeoverByStaffId = requesterStaffId;
			ticket.pendingTakeoverRequestedAt = now;
			ticket.pendingTakeoverReason = reason?.trim() || null;
			ticket.updatedAt = now;
			return buildDetail(ticket);
		},

		async approveSupportTicketTakeover(ticketId, ownerStaffId, systemMessage) {
			const ticket = store.supportTickets.get(ticketId);
			if (!ticket) throw new AppError('NOT_FOUND', 404);
			if (ticket.status === 'closed') throw new AppError('TICKET_CLOSED', 409);
			if (ticket.assignedStaffId !== ownerStaffId) {
				throw new AppError('TICKET_ASSIGNED_TO_OTHER', 409);
			}
			if (!ticket.pendingTakeoverByStaffId) {
				throw new AppError('TAKEOVER_REQUEST_NOT_FOUND', 409);
			}
			const now = new Date();
			const newOwnerId = ticket.pendingTakeoverByStaffId;
			ticket.assignedStaffId = newOwnerId;
			ticket.lastHandledByStaffId = newOwnerId;
			if (!ticket.firstClaimedAt) {
				ticket.firstClaimedAt = now;
			}
			if (ticket.status === 'open') ticket.status = 'in_progress';
			clearPendingTakeover(ticket);
			ticket.updatedAt = now;
			pushSystemEvent(ticket, newOwnerId, systemMessage, now);
			return buildDetail(ticket);
		},

		async rejectSupportTicketTakeover(ticketId, ownerStaffId) {
			const ticket = store.supportTickets.get(ticketId);
			if (!ticket) throw new AppError('NOT_FOUND', 404);
			if (ticket.status === 'closed') throw new AppError('TICKET_CLOSED', 409);
			if (ticket.assignedStaffId !== ownerStaffId) {
				throw new AppError('TICKET_ASSIGNED_TO_OTHER', 409);
			}
			if (!ticket.pendingTakeoverByStaffId) {
				throw new AppError('TAKEOVER_REQUEST_NOT_FOUND', 409);
			}
			clearPendingTakeover(ticket);
			ticket.updatedAt = new Date();
			return buildDetail(ticket);
		},

		async cancelSupportTicketTakeover(ticketId, requesterStaffId) {
			const ticket = store.supportTickets.get(ticketId);
			if (!ticket) throw new AppError('NOT_FOUND', 404);
			if (ticket.pendingTakeoverByStaffId !== requesterStaffId) {
				throw new AppError('TAKEOVER_REQUEST_NOT_FOUND', 409);
			}
			clearPendingTakeover(ticket);
			ticket.updatedAt = new Date();
			return buildDetail(ticket);
		},

		async releaseSupportTicket(ticketId, actorUserId, systemMessage) {
			const ticket = store.supportTickets.get(ticketId);
			if (!ticket) throw new AppError('NOT_FOUND', 404);
			if (ticket.status === 'closed') throw new AppError('TICKET_CLOSED', 409);
			// Idempotent: if already unassigned in queue, return without duplicate system messages
			if (ticket.assignedStaffId === null) {
				return buildDetail(ticket);
			}
			const now = new Date();
			// Preserve lastHandledByStaffId & firstClaimedAt for attribution history
			ticket.lastHandledByStaffId = ticket.assignedStaffId;
			ticket.assignedStaffId = null;
			ticket.status = 'open';
			ticket.resolvedAt = null;
			ticket.queuedAt = now;
			clearPendingTakeover(ticket);
			ticket.updatedAt = now;
			pushSystemEvent(ticket, actorUserId, systemMessage, now);
			return buildDetail(ticket);
		},

		async resolveSupportTicket(ticketId, actorUserId, systemMessage) {
			const ticket = store.supportTickets.get(ticketId);
			if (!ticket) throw new AppError('NOT_FOUND', 404);
			if (ticket.status === 'closed') throw new AppError('TICKET_CLOSED', 409);
			const now = new Date();
			ticket.status = 'resolved';
			ticket.resolvedAt = now;
			clearPendingTakeover(ticket);
			ticket.updatedAt = now;
			pushSystemEvent(ticket, actorUserId, systemMessage, now);
			return buildDetail(ticket);
		},

		async reopenSupportTicket(ticketId, actorUserId, systemMessage) {
			const ticket = store.supportTickets.get(ticketId);
			if (!ticket) throw new AppError('NOT_FOUND', 404);
			if (ticket.status === 'closed') throw new AppError('TICKET_CLOSED', 409);
			const now = new Date();
			ticket.status = ticket.assignedStaffId ? 'in_progress' : 'open';
			ticket.resolvedAt = null;
			ticket.updatedAt = now;
			pushSystemEvent(ticket, actorUserId, systemMessage, now);
			return buildDetail(ticket);
		},

		async closeSupportTicket(input) {
			const ticket = store.supportTickets.get(input.ticketId);
			if (!ticket) throw new AppError('NOT_FOUND', 404);
			if (ticket.status === 'closed') return buildDetail(ticket);
			const now = new Date();
			ticket.status = 'closed';
			ticket.closedAt = now;
			ticket.closedByRole = input.actorRole;
			ticket.closeReason = input.closeReason;
			clearPendingTakeover(ticket);
			ticket.updatedAt = now;
			pushSystemEvent(ticket, input.actorUserId, input.systemMessage, now);
			return buildDetail(ticket);
		},

		async rateSupportTicket(input) {
			const ticket = store.supportTickets.get(input.ticketId);
			if (!ticket) throw new AppError('NOT_FOUND', 404);
			if (ticket.csatRating !== null) throw new AppError('TICKET_ALREADY_RATED', 409);
			const now = new Date();
			ticket.csatRating = input.rating;
			ticket.csatComment = input.comment;
			ticket.ratedAt = now;
			ticket.updatedAt = now;
			pushSystemEvent(ticket, input.customerUserId, input.systemMessage, now);
			return buildDetail(ticket);
		},

		async updateSupportTicketStatus(ticketId, status, assignedStaffId) {
			const ticket = store.supportTickets.get(ticketId);
			if (!ticket) throw new AppError('NOT_FOUND', 404);
			const now = new Date();
			ticket.status = status;
			ticket.updatedAt = now;
			if (assignedStaffId !== undefined) {
				ticket.assignedStaffId = assignedStaffId;
				if (assignedStaffId !== null) {
					ticket.lastHandledByStaffId = assignedStaffId;
					if (!ticket.firstClaimedAt) ticket.firstClaimedAt = now;
				} else if (status === 'open') {
					ticket.queuedAt = now;
				}
			}
			if (status === 'resolved') {
				ticket.resolvedAt = now;
			} else if (status !== 'closed') {
				ticket.resolvedAt = null;
			}
			if (status === 'closed') {
				clearPendingTakeover(ticket);
			}
			ticket.closedAt = status === 'closed' ? now : null;
			return buildDetail(ticket);
		},

		async countOpenSupportTickets() {
			let count = 0;
			for (const t of store.supportTickets.values()) {
				if (t.status === 'open' || t.status === 'in_progress') count++;
			}
			return count;
		}
	};
}

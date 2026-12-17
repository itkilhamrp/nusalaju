// Copyright (C) 2026 Transport Reservation Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { z } from 'zod';
import type { SafeUser } from '#lib/domain/types.ts';
import {
	canRateSupportTicket,
	canTransitionSupportStatus,
	type SupportCategory,
	type SupportPriority,
	type SupportTicketDetail,
	type SupportTicketStatus,
	type SupportTicketSummary
} from '#lib/domain/support.ts';
import { canForceTakeover } from '#lib/domain/support-lifecycle.ts';
import { normalizeLookupCode } from '#lib/domain/codes.ts';
import { getEnv } from '../config/env.ts';
import { AppError } from '../errors.ts';
import { getRepository } from '../repositories/index.ts';
import { publishSupportTicketUpdate } from '../realtime/support-hub.ts';

const createTicketSchema = z.object({
	category: z.enum(['payment', 'refund', 'schedule', 'checkin', 'account', 'other']),
	subject: z.string().trim().min(5).max(160),
	message: z.string().trim().min(5).max(2000),
	bookingCode: z.string().trim().max(16).optional(),
	priority: z.enum(['normal', 'urgent']).optional()
});

const replySchema = z.object({
	body: z.string().trim().min(1).max(2000)
});

const statusSchema = z.enum(['open', 'in_progress', 'resolved', 'closed']);

const rateSchema = z.object({
	rating: z.coerce.number().int().min(1).max(5),
	comment: z.string().trim().max(500).optional()
});

const closeReasonSchema = z.string().trim().max(160).optional();
const takeoverReasonSchema = z.string().trim().max(200).optional();

function isStaffOrAdmin(user: SafeUser): boolean {
	return user.role === 'staff' || user.role === 'admin';
}

export function getSupportAutomationConfig() {
	const env = getEnv();
	return {
		queueTimeoutMinutes: env.SUPPORT_QUEUE_TIMEOUT_MINUTES,
		resolveTimeoutMinutes: env.SUPPORT_RESOLVE_TIMEOUT_MINUTES,
		takeoverEscalationSeconds: env.SUPPORT_TAKEOVER_ESCALATION_SECONDS
	};
}

/**
 * Dual-layer expiration: closes any unassigned `open` tickets past 15m (since `queuedAt`)
 * and any `resolved` tickets awaiting customer confirmation past 5m,
 * broadcasting SSE updates and writing audit logs.
 */
export async function expireStaleSupportTicketsService(now: Date = new Date()): Promise<number> {
	const cfg = getSupportAutomationConfig();
	const repo = getRepository();
	const expired = await repo.expireStaleSupportTickets({
		queueTimeoutMinutes: cfg.queueTimeoutMinutes,
		resolveTimeoutMinutes: cfg.resolveTimeoutMinutes,
		now,
		queueCloseReason: `Ditutup otomatis — antrean melebihi ${cfg.queueTimeoutMinutes} menit tanpa petugas`,
		queueSystemMessage: `Sesi percakapan ditutup otomatis karena belum ada petugas CS yang tersedia dalam ${cfg.queueTimeoutMinutes} menit. Silakan mulai percakapan baru jika masih memerlukan bantuan.`,
		resolveCloseReason: `Ditutup otomatis — tidak ada konfirmasi pelanggan dalam ${cfg.resolveTimeoutMinutes} menit`,
		resolveSystemMessage: `Sesi percakapan ditutup otomatis karena tidak ada konfirmasi dalam ${cfg.resolveTimeoutMinutes} menit setelah ditandai selesai.`
	});

	for (const ticket of expired) {
		publishSupportTicketUpdate(ticket);
		await repo.writeAuditLog({
			actorUserId: ticket.assignedStaffId ?? ticket.lastHandledByStaffId ?? ticket.userId,
			action: 'support_ticket.auto_closed',
			entityType: 'support_ticket',
			entityId: ticket.id,
			metadata: {
				ticketCode: ticket.ticketCode,
				closeReason: ticket.closeReason
			}
		});
	}

	return expired.length;
}

export async function findActiveSupportTicketForUserService(
	userId: string
): Promise<SupportTicketSummary | null> {
	await expireStaleSupportTicketsService();
	return getRepository().findActiveSupportTicketByUser(userId);
}

export async function createSupportTicketService(
	user: SafeUser,
	rawInput: {
		category: string;
		subject: string;
		message: string;
		bookingCode?: string;
		priority?: string;
	}
): Promise<SupportTicketDetail> {
	const parsed = createTicketSchema.safeParse(rawInput);
	if (!parsed.success) {
		throw new AppError('VALIDATION_FAILED', 400, {
			issues: parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message }))
		});
	}

	await expireStaleSupportTicketsService();

	const repo = getRepository();
	const activeTicket = await repo.findActiveSupportTicketByUser(user.id);
	if (activeTicket) {
		throw new AppError('ACTIVE_SUPPORT_TICKET_EXISTS', 409, {
			ticketCode: activeTicket.ticketCode
		});
	}

	let bookingId: string | null = null;
	let verifiedBookingCode: string | null = null;

	const rawCode = parsed.data.bookingCode?.trim();
	if (rawCode) {
		const normCode = normalizeLookupCode(rawCode);
		const booking = await repo.getBookingByCode(normCode);
		if (!booking) {
			throw new AppError('NOT_FOUND', 404, { field: 'bookingCode' });
		}
		if (!isStaffOrAdmin(user) && booking.userId !== user.id) {
			throw new AppError('FORBIDDEN', 403);
		}
		bookingId = booking.id;
		verifiedBookingCode = booking.bookingCode;
	}

	const created = await repo.createSupportTicket({
		userId: user.id,
		bookingId,
		bookingCode: verifiedBookingCode,
		category: parsed.data.category as SupportCategory,
		subject: parsed.data.subject,
		message: parsed.data.message,
		priority: (parsed.data.priority ?? 'normal') as SupportPriority
	});

	await repo.writeAuditLog({
		actorUserId: user.id,
		action: 'support_ticket.created',
		entityType: 'support_ticket',
		entityId: created.id,
		metadata: {
			ticketCode: created.ticketCode,
			category: created.category,
			bookingCode: created.bookingCode
		}
	});

	return created;
}

export async function getAuthorizedSupportTicketService(
	ticketCode: string,
	user: SafeUser
): Promise<SupportTicketDetail> {
	await expireStaleSupportTicketsService();
	const repo = getRepository();
	const ticket = await repo.getSupportTicketByCode(ticketCode);
	if (!ticket) throw new AppError('NOT_FOUND', 404);
	if (!isStaffOrAdmin(user) && ticket.userId !== user.id) {
		throw new AppError('FORBIDDEN', 403);
	}
	return ticket;
}

/**
 * Enforces Traveloka-grade anti-collision & closed-session locks:
 * - Closed sessions cannot receive new messages (409 TICKET_CLOSED).
 * - Staff/Admin MUST claim a session first (409 TICKET_NOT_CLAIMED).
 * - Staff/Admin CANNOT reply to a session owned by another agent (409 TICKET_ASSIGNED_TO_OTHER).
 */
export async function replySupportTicketService(
	ticketCode: string,
	user: SafeUser,
	rawBody: string
): Promise<SupportTicketDetail> {
	const parsed = replySchema.safeParse({ body: rawBody });
	if (!parsed.success) {
		throw new AppError('VALIDATION_FAILED', 400);
	}
	const ticket = await getAuthorizedSupportTicketService(ticketCode, user);
	if (ticket.status === 'closed') {
		throw new AppError('TICKET_CLOSED', 409);
	}

	if (isStaffOrAdmin(user) && ticket.userId !== user.id) {
		if (!ticket.assignedStaffId) {
			throw new AppError('TICKET_NOT_CLAIMED', 409);
		}
		if (ticket.assignedStaffId !== user.id) {
			throw new AppError('TICKET_ASSIGNED_TO_OTHER', 409, {
				assignedStaffName: ticket.assignedStaffName
			});
		}
	}

	const repo = getRepository();
	const updated = await repo.addSupportMessage({
		ticketId: ticket.id,
		senderUserId: user.id,
		senderRole: ticket.userId === user.id ? 'customer' : user.role,
		body: parsed.data.body,
		messageType: 'text'
	});

	publishSupportTicketUpdate(updated);

	await repo.writeAuditLog({
		actorUserId: user.id,
		action: 'support_ticket.replied',
		entityType: 'support_ticket',
		entityId: ticket.id,
		metadata: {
			ticketCode: ticket.ticketCode,
			senderRole: user.role
		}
	});

	return updated;
}

export async function claimSupportTicketService(
	ticketCode: string,
	staffUser: SafeUser
): Promise<SupportTicketDetail> {
	if (!isStaffOrAdmin(staffUser)) throw new AppError('FORBIDDEN', 403);
	const ticket = await getAuthorizedSupportTicketService(ticketCode, staffUser);
	if (ticket.status === 'closed') throw new AppError('TICKET_CLOSED', 409);
	if (ticket.userId === staffUser.id) {
		throw new AppError('SUPPORT_SELF_CLAIM_FORBIDDEN', 403);
	}

	const repo = getRepository();
	const sysMsg = `${staffUser.fullName} (Petugas CS) bergabung ke percakapan.`;
	const updated = await repo.claimSupportTicket(ticket.id, staffUser.id, sysMsg);
	publishSupportTicketUpdate(updated);

	await repo.writeAuditLog({
		actorUserId: staffUser.id,
		action: 'support_ticket.claimed',
		entityType: 'support_ticket',
		entityId: ticket.id,
		metadata: { ticketCode: ticket.ticketCode }
	});

	return updated;
}

/**
 * Step 1 of Two-Party Handover: requester asks current owner to approve takeover.
 * Does NOT broadcast anything to customer until approved.
 */
export async function requestTakeoverService(
	ticketCode: string,
	requesterStaff: SafeUser,
	rawReason?: string
): Promise<SupportTicketDetail> {
	if (!isStaffOrAdmin(requesterStaff)) throw new AppError('FORBIDDEN', 403);
	const ticket = await getAuthorizedSupportTicketService(ticketCode, requesterStaff);
	if (ticket.status === 'closed') throw new AppError('TICKET_CLOSED', 409);
	if (ticket.userId === requesterStaff.id) {
		throw new AppError('SUPPORT_SELF_CLAIM_FORBIDDEN', 403);
	}
	if (!ticket.assignedStaffId) throw new AppError('TICKET_NOT_CLAIMED', 409);
	if (ticket.assignedStaffId === requesterStaff.id) return ticket;

	const parsedReason = takeoverReasonSchema.safeParse(rawReason);
	const reason = parsedReason.success && parsedReason.data ? parsedReason.data : null;

	const repo = getRepository();
	const updated = await repo.requestSupportTicketTakeover(ticket.id, requesterStaff.id, reason);
	publishSupportTicketUpdate(updated);

	await repo.writeAuditLog({
		actorUserId: requesterStaff.id,
		action: 'support_ticket.takeover_requested',
		entityType: 'support_ticket',
		entityId: ticket.id,
		metadata: {
			ticketCode: ticket.ticketCode,
			currentOwnerStaffId: ticket.assignedStaffId,
			reason
		}
	});

	return updated;
}

/**
 * Step 2a of Two-Party Handover: current owner approves the pending transfer.
 */
export async function approveTakeoverService(
	ticketCode: string,
	ownerStaff: SafeUser
): Promise<SupportTicketDetail> {
	if (!isStaffOrAdmin(ownerStaff)) throw new AppError('FORBIDDEN', 403);
	const ticket = await getAuthorizedSupportTicketService(ticketCode, ownerStaff);
	if (ticket.status === 'closed') throw new AppError('TICKET_CLOSED', 409);
	if (ticket.assignedStaffId !== ownerStaff.id) {
		throw new AppError('TICKET_ASSIGNED_TO_OTHER', 409);
	}
	if (!ticket.pendingTakeoverByStaffId) {
		throw new AppError('TAKEOVER_REQUEST_NOT_FOUND', 409);
	}

	const newOwnerName = ticket.pendingTakeoverByStaffName ?? 'Petugas CS';
	const prevOwnerName = ticket.assignedStaffName ?? ownerStaff.fullName;
	const sysMsg = `${newOwnerName} (Petugas CS) mengambil alih percakapan dari ${prevOwnerName}.`;

	const repo = getRepository();
	const updated = await repo.approveSupportTicketTakeover(ticket.id, ownerStaff.id, sysMsg);
	publishSupportTicketUpdate(updated);

	await repo.writeAuditLog({
		actorUserId: ownerStaff.id,
		action: 'support_ticket.takeover_approved',
		entityType: 'support_ticket',
		entityId: ticket.id,
		metadata: {
			ticketCode: ticket.ticketCode,
			newOwnerStaffId: updated.assignedStaffId
		}
	});

	return updated;
}

/**
 * Step 2b of Two-Party Handover: current owner rejects the pending transfer.
 */
export async function rejectTakeoverService(
	ticketCode: string,
	ownerStaff: SafeUser
): Promise<SupportTicketDetail> {
	if (!isStaffOrAdmin(ownerStaff)) throw new AppError('FORBIDDEN', 403);
	const ticket = await getAuthorizedSupportTicketService(ticketCode, ownerStaff);
	if (ticket.status === 'closed') throw new AppError('TICKET_CLOSED', 409);
	if (ticket.assignedStaffId !== ownerStaff.id) {
		throw new AppError('TICKET_ASSIGNED_TO_OTHER', 409);
	}
	if (!ticket.pendingTakeoverByStaffId) {
		throw new AppError('TAKEOVER_REQUEST_NOT_FOUND', 409);
	}

	const repo = getRepository();
	const rejectedRequesterId = ticket.pendingTakeoverByStaffId;
	const updated = await repo.rejectSupportTicketTakeover(ticket.id, ownerStaff.id);
	publishSupportTicketUpdate(updated);

	await repo.writeAuditLog({
		actorUserId: ownerStaff.id,
		action: 'support_ticket.takeover_rejected',
		entityType: 'support_ticket',
		entityId: ticket.id,
		metadata: {
			ticketCode: ticket.ticketCode,
			rejectedRequesterId
		}
	});

	return updated;
}

/**
 * Requester withdraws their pending takeover request.
 */
export async function cancelTakeoverService(
	ticketCode: string,
	requesterStaff: SafeUser
): Promise<SupportTicketDetail> {
	if (!isStaffOrAdmin(requesterStaff)) throw new AppError('FORBIDDEN', 403);
	const ticket = await getAuthorizedSupportTicketService(ticketCode, requesterStaff);
	if (ticket.status === 'closed') throw new AppError('TICKET_CLOSED', 409);
	if (ticket.pendingTakeoverByStaffId !== requesterStaff.id) {
		throw new AppError('TAKEOVER_REQUEST_NOT_FOUND', 409);
	}

	const repo = getRepository();
	const updated = await repo.cancelSupportTicketTakeover(ticket.id, requesterStaff.id);
	publishSupportTicketUpdate(updated);

	await repo.writeAuditLog({
		actorUserId: requesterStaff.id,
		action: 'support_ticket.takeover_cancelled',
		entityType: 'support_ticket',
		entityId: ticket.id,
		metadata: { ticketCode: ticket.ticketCode }
	});

	return updated;
}

/**
 * Admin-only deadlock escape: force takeover only after pending takeover request
 * has gone unanswered for SUPPORT_TAKEOVER_ESCALATION_SECONDS (default 120s).
 */
export async function forceTakeoverService(
	ticketCode: string,
	adminUser: SafeUser
): Promise<SupportTicketDetail> {
	if (adminUser.role !== 'admin') throw new AppError('FORBIDDEN', 403);
	const ticket = await getAuthorizedSupportTicketService(ticketCode, adminUser);
	if (ticket.status === 'closed') throw new AppError('TICKET_CLOSED', 409);
	if (ticket.userId === adminUser.id) {
		throw new AppError('SUPPORT_SELF_CLAIM_FORBIDDEN', 403);
	}

	const cfg = getSupportAutomationConfig();
	if (!canForceTakeover(ticket, cfg.takeoverEscalationSeconds)) {
		throw new AppError('TAKEOVER_ESCALATION_NOT_READY', 409);
	}

	const prevName = ticket.assignedStaffName ?? 'antrean';
	const sysMsg = `${adminUser.fullName} (Supervisor CS) mengambil alih percakapan dari ${prevName}.`;

	const repo = getRepository();
	const updated = await repo.takeoverSupportTicket(ticket.id, adminUser.id, sysMsg);
	publishSupportTicketUpdate(updated);

	await repo.writeAuditLog({
		actorUserId: adminUser.id,
		action: 'support_ticket.takeover_forced',
		entityType: 'support_ticket',
		entityId: ticket.id,
		metadata: {
			ticketCode: ticket.ticketCode,
			previousStaffId: ticket.assignedStaffId
		}
	});

	return updated;
}

/**
 * Legacy direct takeover kept for unit tests / internal callers when needed;
 * interactive UI uses requestTakeoverService + approveTakeoverService.
 */
export async function takeoverSupportTicketService(
	ticketCode: string,
	newStaffUser: SafeUser
): Promise<SupportTicketDetail> {
	if (!isStaffOrAdmin(newStaffUser)) throw new AppError('FORBIDDEN', 403);
	const ticket = await getAuthorizedSupportTicketService(ticketCode, newStaffUser);
	if (ticket.status === 'closed') throw new AppError('TICKET_CLOSED', 409);
	if (ticket.userId === newStaffUser.id) {
		throw new AppError('SUPPORT_SELF_CLAIM_FORBIDDEN', 403);
	}

	const repo = getRepository();
	const prevName = ticket.assignedStaffName ?? 'antrean';
	const sysMsg = `${newStaffUser.fullName} (Petugas CS) mengambil alih percakapan dari ${prevName}.`;
	const updated = await repo.takeoverSupportTicket(ticket.id, newStaffUser.id, sysMsg);
	publishSupportTicketUpdate(updated);

	await repo.writeAuditLog({
		actorUserId: newStaffUser.id,
		action: 'support_ticket.taken_over',
		entityType: 'support_ticket',
		entityId: ticket.id,
		metadata: {
			ticketCode: ticket.ticketCode,
			previousStaffId: ticket.assignedStaffId
		}
	});

	return updated;
}

export async function releaseSupportTicketService(
	ticketCode: string,
	staffUser: SafeUser
): Promise<SupportTicketDetail> {
	if (!isStaffOrAdmin(staffUser)) throw new AppError('FORBIDDEN', 403);
	const ticket = await getAuthorizedSupportTicketService(ticketCode, staffUser);
	if (ticket.status === 'closed') throw new AppError('TICKET_CLOSED', 409);
	// Idempotent: if already released/unassigned, avoid duplicate system timeline messages
	if (!ticket.assignedStaffId) {
		return ticket;
	}
	if (ticket.assignedStaffId !== staffUser.id && staffUser.role !== 'admin') {
		throw new AppError('TICKET_ASSIGNED_TO_OTHER', 409);
	}

	const repo = getRepository();
	const sysMsg = `${staffUser.fullName} mengembalikan sesi ke antrean CS. Petugas berikutnya akan segera bergabung.`;
	const updated = await repo.releaseSupportTicket(ticket.id, staffUser.id, sysMsg);
	publishSupportTicketUpdate(updated);

	await repo.writeAuditLog({
		actorUserId: staffUser.id,
		action: 'support_ticket.released',
		entityType: 'support_ticket',
		entityId: ticket.id,
		metadata: { ticketCode: ticket.ticketCode }
	});

	return updated;
}

export async function resolveSupportTicketService(
	ticketCode: string,
	staffUser: SafeUser
): Promise<SupportTicketDetail> {
	if (!isStaffOrAdmin(staffUser)) throw new AppError('FORBIDDEN', 403);
	const ticket = await getAuthorizedSupportTicketService(ticketCode, staffUser);
	if (ticket.status === 'closed') throw new AppError('TICKET_CLOSED', 409);
	if (!ticket.assignedStaffId) throw new AppError('TICKET_NOT_CLAIMED', 409);
	if (ticket.assignedStaffId !== staffUser.id && staffUser.role !== 'admin') {
		throw new AppError('TICKET_ASSIGNED_TO_OTHER', 409);
	}

	const repo = getRepository();
	const sysMsg = `${staffUser.fullName} menandai kendala ini selesai. Silakan konfirmasi apakah masalah Anda sudah teratasi.`;
	const updated = await repo.resolveSupportTicket(ticket.id, staffUser.id, sysMsg);
	publishSupportTicketUpdate(updated);

	await repo.writeAuditLog({
		actorUserId: staffUser.id,
		action: 'support_ticket.resolved',
		entityType: 'support_ticket',
		entityId: ticket.id,
		metadata: { ticketCode: ticket.ticketCode }
	});

	return updated;
}

export async function reopenSupportTicketService(
	ticketCode: string,
	user: SafeUser
): Promise<SupportTicketDetail> {
	const ticket = await getAuthorizedSupportTicketService(ticketCode, user);
	if (ticket.status === 'closed') throw new AppError('TICKET_CLOSED', 409);
	if (ticket.status !== 'resolved') return ticket;

	const isCustomerOwner = ticket.userId === user.id;
	if (!isCustomerOwner && user.role !== 'admin') {
		if (!ticket.assignedStaffId) {
			throw new AppError('TICKET_NOT_CLAIMED', 409);
		}
		if (ticket.assignedStaffId !== user.id) {
			throw new AppError('TICKET_ASSIGNED_TO_OTHER', 409);
		}
	}

	const repo = getRepository();
	const sysMsg = `${user.fullName} melanjutkan percakapan karena masih memerlukan bantuan.`;
	const updated = await repo.reopenSupportTicket(ticket.id, user.id, sysMsg);
	publishSupportTicketUpdate(updated);

	await repo.writeAuditLog({
		actorUserId: user.id,
		action: 'support_ticket.reopened',
		entityType: 'support_ticket',
		entityId: ticket.id,
		metadata: { ticketCode: ticket.ticketCode }
	});

	return updated;
}

export async function closeSupportTicketService(
	ticketCode: string,
	user: SafeUser,
	rawReason?: string
): Promise<SupportTicketDetail> {
	const parsedReason = closeReasonSchema.safeParse(rawReason);
	const closeReason = parsedReason.success && parsedReason.data ? parsedReason.data : null;

	const ticket = await getAuthorizedSupportTicketService(ticketCode, user);
	if (ticket.status === 'closed') return ticket;

	const isOwner = ticket.userId === user.id;
	if (!isOwner && isStaffOrAdmin(user) && user.role !== 'admin') {
		if (!ticket.assignedStaffId) {
			throw new AppError('TICKET_NOT_CLAIMED', 409);
		}
		if (ticket.assignedStaffId !== user.id) {
			throw new AppError('TICKET_ASSIGNED_TO_OTHER', 409);
		}
	}

	const actorRole = isOwner ? 'customer' : user.role;
	const sysMsg = isOwner
		? 'Sesi percakapan diakhiri oleh pelanggan. Terima kasih telah menghubungi Nusalaju.'
		: `Sesi percakapan ditutup oleh ${user.fullName} (${user.role === 'admin' ? 'Supervisor CS' : 'Petugas CS'}).${closeReason ? ` Catatan: ${closeReason}` : ''}`;

	const repo = getRepository();
	const updated = await repo.closeSupportTicket({
		ticketId: ticket.id,
		actorUserId: user.id,
		actorRole,
		closeReason,
		systemMessage: sysMsg
	});
	publishSupportTicketUpdate(updated);

	await repo.writeAuditLog({
		actorUserId: user.id,
		action: 'support_ticket.closed',
		entityType: 'support_ticket',
		entityId: ticket.id,
		metadata: { ticketCode: ticket.ticketCode, closedByRole: actorRole, closeReason }
	});

	return updated;
}

export async function rateSupportTicketService(
	ticketCode: string,
	customerUser: SafeUser,
	rawInput: { rating: unknown; comment?: string }
): Promise<SupportTicketDetail> {
	const parsed = rateSchema.safeParse(rawInput);
	if (!parsed.success) {
		throw new AppError('VALIDATION_FAILED', 400);
	}
	const ticket = await getAuthorizedSupportTicketService(ticketCode, customerUser);
	if (ticket.userId !== customerUser.id) {
		throw new AppError('FORBIDDEN', 403);
	}
	if (!canRateSupportTicket(ticket, customerUser)) {
		throw new AppError(
			ticket.csatRating !== null ? 'TICKET_ALREADY_RATED' : 'VALIDATION_FAILED',
			ticket.csatRating !== null ? 409 : 400
		);
	}

	const stars = '★'.repeat(parsed.data.rating) + '☆'.repeat(5 - parsed.data.rating);
	const comment = parsed.data.comment?.trim() || null;
	const sysMsg = `Pelanggan memberikan penilaian layanan: ${stars} (${parsed.data.rating}/5).`;

	const repo = getRepository();
	let updated = await repo.rateSupportTicket({
		ticketId: ticket.id,
		customerUserId: customerUser.id,
		rating: parsed.data.rating,
		comment,
		systemMessage: sysMsg
	});

	if (updated.status === 'resolved') {
		updated = await repo.closeSupportTicket({
			ticketId: ticket.id,
			actorUserId: customerUser.id,
			actorRole: 'customer',
			closeReason: 'Masalah teratasi & dinilai pelanggan',
			systemMessage: 'Sesi percakapan selesai dan ditutup oleh pelanggan.'
		});
	}

	publishSupportTicketUpdate(updated);

	await repo.writeAuditLog({
		actorUserId: customerUser.id,
		action: 'support_ticket.rated',
		entityType: 'support_ticket',
		entityId: ticket.id,
		metadata: {
			ticketCode: ticket.ticketCode,
			rating: parsed.data.rating,
			attributedStaffId: ticket.assignedStaffId ?? ticket.lastHandledByStaffId
		}
	});

	return updated;
}

export async function updateSupportTicketStatusService(
	ticketCode: string,
	user: SafeUser,
	rawStatus: string
): Promise<SupportTicketDetail> {
	const parsed = statusSchema.safeParse(rawStatus);
	if (!parsed.success) {
		throw new AppError('VALIDATION_FAILED', 400);
	}
	const nextStatus = parsed.data as SupportTicketStatus;
	const ticket = await getAuthorizedSupportTicketService(ticketCode, user);

	if (!canTransitionSupportStatus(ticket.status, nextStatus, user.role)) {
		throw new AppError('FORBIDDEN', 403);
	}

	if (nextStatus === 'closed') {
		return closeSupportTicketService(ticketCode, user);
	}
	if (nextStatus === 'resolved' && isStaffOrAdmin(user)) {
		return resolveSupportTicketService(ticketCode, user);
	}
	if (nextStatus === 'in_progress' && ticket.status === 'open' && isStaffOrAdmin(user)) {
		return claimSupportTicketService(ticketCode, user);
	}
	if ((nextStatus === 'in_progress' || nextStatus === 'open') && ticket.status === 'resolved') {
		return reopenSupportTicketService(ticketCode, user);
	}

	const repo = getRepository();
	const assignedStaffId = isStaffOrAdmin(user) ? (ticket.assignedStaffId ?? user.id) : undefined;
	const updated = await repo.updateSupportTicketStatus(ticket.id, nextStatus, assignedStaffId);
	publishSupportTicketUpdate(updated);

	await repo.writeAuditLog({
		actorUserId: user.id,
		action: 'support_ticket.status_changed',
		entityType: 'support_ticket',
		entityId: ticket.id,
		metadata: { ticketCode: ticket.ticketCode, from: ticket.status, to: nextStatus }
	});

	return updated;
}

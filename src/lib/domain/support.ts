// Copyright (C) 2026 Transport Reservation Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { generateCode } from './codes.ts';
import type { SafeUser, SupportClosedByRole, UserRole } from './types.ts';

export type SupportCategory = 'payment' | 'refund' | 'schedule' | 'checkin' | 'account' | 'other';
export type SupportTicketStatus = 'open' | 'in_progress' | 'resolved' | 'closed';
export type SupportPriority = 'normal' | 'urgent';
export type SupportMessageType = 'text' | 'system';

export const VALID_SUPPORT_CATEGORIES: ReadonlySet<SupportCategory> = new Set([
	'payment',
	'refund',
	'schedule',
	'checkin',
	'account',
	'other'
]);

export const VALID_SUPPORT_STATUSES: ReadonlySet<SupportTicketStatus> = new Set([
	'open',
	'in_progress',
	'resolved',
	'closed'
]);

export interface SupportTicket {
	id: string;
	ticketCode: string;
	userId: string;
	bookingId: string | null;
	bookingCode: string | null;
	category: SupportCategory;
	subject: string;
	status: SupportTicketStatus;
	priority: SupportPriority;
	assignedStaffId: string | null;
	firstClaimedAt: Date | null;
	lastHandledByStaffId: string | null;
	queuedAt: Date;
	resolvedAt: Date | null;
	pendingTakeoverByStaffId: string | null;
	pendingTakeoverRequestedAt: Date | null;
	pendingTakeoverReason: string | null;
	closedByRole: SupportClosedByRole | null;
	closeReason: string | null;
	csatRating: number | null;
	csatComment: string | null;
	ratedAt: Date | null;
	createdAt: Date;
	updatedAt: Date;
	closedAt: Date | null;
}

export interface SupportMessage {
	id: string;
	ticketId: string;
	senderUserId: string;
	senderName: string;
	senderRole: UserRole;
	messageType: SupportMessageType;
	body: string;
	createdAt: Date;
}

export interface SupportTicketSummary extends SupportTicket {
	customerName: string;
	customerEmail: string;
	assignedStaffName: string | null;
	lastHandledByStaffName: string | null;
	pendingTakeoverByStaffName: string | null;
	messageCount: number;
	lastMessagePreview: string;
}

export interface SupportTicketDetail extends SupportTicketSummary {
	messages: SupportMessage[];
}

export function generateSupportTicketCode(): string {
	return `CS${generateCode(8)}`;
}

/**
 * Pure state-transition rule for Customer Service tickets.
 * - Closed sessions are immutable transcripts (customer cannot silently reopen via reply).
 * - From resolved, customer may close or reopen to continue chatting with the assigned agent.
 */
export function canTransitionSupportStatus(
	current: SupportTicketStatus,
	next: SupportTicketStatus,
	actorRole: UserRole
): boolean {
	if (current === next) return true;
	if (current === 'closed') return false;
	if (actorRole === 'staff' || actorRole === 'admin') {
		return VALID_SUPPORT_STATUSES.has(next);
	}
	// Customer may close any non-closed session or reopen a resolved session
	if (next === 'closed') return true;
	if (current === 'resolved' && (next === 'in_progress' || next === 'open')) return true;
	return false;
}

/**
 * Exclusive agent ownership rule (anti-collision):
 * Only the currently assigned staff/admin may send messages in an active (non-closed) session.
 */
export function canStaffReplyToTicket(
	ticket: Pick<SupportTicket, 'status' | 'assignedStaffId'>,
	actor: Pick<SafeUser, 'id' | 'role'>
): boolean {
	if (actor.role !== 'staff' && actor.role !== 'admin') return false;
	if (ticket.status === 'closed') return false;
	return ticket.assignedStaffId !== null && ticket.assignedStaffId === actor.id;
}

/**
 * Customer may send messages only to their own non-closed session.
 */
export function canCustomerReplyToTicket(
	ticket: Pick<SupportTicket, 'status' | 'userId'>,
	actor: Pick<SafeUser, 'id' | 'role'>
): boolean {
	if (ticket.status === 'closed') return false;
	return ticket.userId === actor.id;
}

/**
 * Customer may submit CSAT 1–5 star rating once when session is resolved or closed
 * AND at least one human agent actually handled the session (either currently assigned
 * or previously assigned before being returned to queue).
 * Sessions closed before ever being picked up cannot be rated.
 */
export function canRateSupportTicket(
	ticket: Pick<SupportTicket, 'status' | 'userId' | 'csatRating' | 'assignedStaffId'> & {
		lastHandledByStaffId?: string | null;
	},
	actor: Pick<SafeUser, 'id'>
): boolean {
	if (ticket.userId !== actor.id) return false;
	const effectiveHandlerId = ticket.assignedStaffId ?? ticket.lastHandledByStaffId ?? null;
	if (effectiveHandlerId === null) return false;
	if (ticket.csatRating !== null) return false;
	return ticket.status === 'resolved' || ticket.status === 'closed';
}

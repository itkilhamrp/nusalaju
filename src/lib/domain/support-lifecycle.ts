// Copyright (C) 2026 Transport Reservation Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { SupportTicket } from './support.ts';

export type SupportAssignmentDisplayState =
	| 'active_assigned'
	| 'queued_new'
	| 'queued_returned'
	| 'closed_assigned'
	| 'closed_after_release'
	| 'closed_never_claimed';

/**
 * Single source of truth for displaying agent assignment and closure attribution
 * across Staff Detail, Staff Inbox, and Customer Detail views.
 */
export function getSupportAssignmentDisplayState(
	ticket: Pick<SupportTicket, 'status' | 'assignedStaffId' | 'lastHandledByStaffId'>
): SupportAssignmentDisplayState {
	if (ticket.status === 'closed') {
		if (ticket.assignedStaffId !== null) return 'closed_assigned';
		if (ticket.lastHandledByStaffId !== null) return 'closed_after_release';
		return 'closed_never_claimed';
	}
	if (ticket.assignedStaffId !== null) return 'active_assigned';
	if (ticket.lastHandledByStaffId !== null) return 'queued_returned';
	return 'queued_new';
}

/**
 * Pure deadline calculation for unassigned queue auto-close (default 15 minutes).
 * Uses `queuedAt` (reset on `release`) rather than `createdAt` so requeued tickets
 * receive a fresh SLA window instead of expiring immediately.
 */
export function getQueueDeadline(
	ticket: Pick<SupportTicket, 'status' | 'assignedStaffId' | 'createdAt'> & { queuedAt?: Date },
	queueTimeoutMinutes: number
): Date | null {
	if (ticket.status !== 'open' || ticket.assignedStaffId !== null) return null;
	const queueAnchor = ticket.queuedAt ?? ticket.createdAt;
	return new Date(queueAnchor.getTime() + queueTimeoutMinutes * 60_000);
}

/**
 * Pure deadline calculation for resolved confirmation auto-close (default 5 minutes).
 */
export function getResolveDeadline(
	ticket: Pick<SupportTicket, 'status' | 'resolvedAt'>,
	resolveTimeoutMinutes: number
): Date | null {
	if (ticket.status !== 'resolved' || ticket.resolvedAt === null) return null;
	return new Date(ticket.resolvedAt.getTime() + resolveTimeoutMinutes * 60_000);
}

/**
 * Pure deadline calculation for admin supervisor force-takeover escalation (default 120 seconds).
 */
export function getTakeoverEscalationDeadline(
	ticket: Pick<SupportTicket, 'pendingTakeoverByStaffId' | 'pendingTakeoverRequestedAt'>,
	escalationSeconds: number
): Date | null {
	if (!ticket.pendingTakeoverByStaffId || !ticket.pendingTakeoverRequestedAt) return null;
	return new Date(ticket.pendingTakeoverRequestedAt.getTime() + escalationSeconds * 1000);
}

export function isQueueExpired(
	ticket: Pick<SupportTicket, 'status' | 'assignedStaffId' | 'createdAt'> & { queuedAt?: Date },
	queueTimeoutMinutes: number,
	now: Date = new Date()
): boolean {
	const deadline = getQueueDeadline(ticket, queueTimeoutMinutes);
	return deadline !== null && now.getTime() >= deadline.getTime();
}

export function isResolveExpired(
	ticket: Pick<SupportTicket, 'status' | 'resolvedAt'>,
	resolveTimeoutMinutes: number,
	now: Date = new Date()
): boolean {
	const deadline = getResolveDeadline(ticket, resolveTimeoutMinutes);
	return deadline !== null && now.getTime() >= deadline.getTime();
}

export function canForceTakeover(
	ticket: Pick<SupportTicket, 'status' | 'pendingTakeoverByStaffId' | 'pendingTakeoverRequestedAt'>,
	escalationSeconds: number,
	now: Date = new Date()
): boolean {
	if (ticket.status === 'closed') return false;
	const deadline = getTakeoverEscalationDeadline(ticket, escalationSeconds);
	return deadline !== null && now.getTime() >= deadline.getTime();
}

/**
 * Formats remaining milliseconds as MM:SS for live UI countdowns.
 */
export function formatCountdownMmSs(remainingMs: number): string {
	const clampedSeconds = Math.max(0, Math.ceil(remainingMs / 1000));
	const minutes = Math.floor(clampedSeconds / 60);
	const seconds = clampedSeconds % 60;
	return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

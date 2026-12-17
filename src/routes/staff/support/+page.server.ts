// Copyright (C) 2026 Transport Reservation Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { error, redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import type { SupportCategory, SupportTicketStatus } from '#lib/domain/support.ts';
import type { SupportAssigneeFilter } from '#lib/server/repositories/types.ts';
import { getRepository } from '#lib/server/repositories/index.ts';
import { expireStaleSupportTicketsService } from '#lib/server/services/support.service.ts';

const VALID_STATUSES = new Set<SupportTicketStatus>(['open', 'in_progress', 'resolved', 'closed']);
const VALID_CATEGORIES = new Set<SupportCategory>([
	'payment',
	'refund',
	'schedule',
	'checkin',
	'account',
	'other'
]);
const VALID_ASSIGNEES = new Set<SupportAssigneeFilter>(['unassigned', 'mine', 'others']);

export const load: PageServerLoad = async ({ locals, url }) => {
	if (!locals.user) throw redirect(303, '/login?redirectTo=%2Fstaff%2Fsupport');
	if (locals.user.role !== 'staff' && locals.user.role !== 'admin') {
		throw error(403, 'FORBIDDEN');
	}

	await expireStaleSupportTicketsService();

	const rawStatus = url.searchParams.get('status') ?? '';
	const statusFilter = VALID_STATUSES.has(rawStatus as SupportTicketStatus)
		? (rawStatus as SupportTicketStatus)
		: undefined;

	const rawCategory = url.searchParams.get('category') ?? '';
	const categoryFilter = VALID_CATEGORIES.has(rawCategory as SupportCategory)
		? (rawCategory as SupportCategory)
		: undefined;

	const rawAssignee = url.searchParams.get('assignee') ?? '';
	const assigneeFilter = VALID_ASSIGNEES.has(rawAssignee as SupportAssigneeFilter)
		? (rawAssignee as SupportAssigneeFilter)
		: undefined;

	const q = (url.searchParams.get('q') ?? '').trim();
	const page = Math.max(1, Number(url.searchParams.get('page') ?? '1') || 1);

	const repo = getRepository();
	const [tickets, unassignedCount, myActiveCount, pendingPayments] = await Promise.all([
		repo.listStaffSupportTickets({
			status: statusFilter,
			category: categoryFilter,
			assignee: assigneeFilter,
			viewerUserId: locals.user.id,
			query: q || undefined,
			page,
			pageSize: 15
		}),
		repo.listStaffSupportTickets({ assignee: 'unassigned', page: 1, pageSize: 1 }).then((r) => r.total),
		repo
			.listStaffSupportTickets({
				assignee: 'mine',
				viewerUserId: locals.user.id,
				status: 'in_progress',
				page: 1,
				pageSize: 1
			})
			.then((r) => r.total),
		repo.listPendingVerifications().then((r) => r.length)
	]);

	return {
		tickets,
		unassignedCount,
		myActiveCount,
		pendingVerifications: pendingPayments,
		filters: {
			status: statusFilter ?? '',
			category: categoryFilter ?? '',
			assignee: assigneeFilter ?? '',
			q
		}
	};
};

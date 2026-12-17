// Copyright (C) 2026 Transport Reservation Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { RequestHandler } from './$types';
import { getRepository } from '#lib/server/repositories/index.ts';

/**
 * Mitigate OWASP CSV Formula Injection by prefixing dangerous leading characters with a single quote.
 */
export function _sanitizeCsvCell(raw: unknown): string {
	const str = raw === null || raw === undefined ? '' : String(raw);
	const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
	return `"${safe.replace(/"/g, '""')}"`;
}

export const GET: RequestHandler = async ({ locals, url }) => {
	if (!locals.user) {
		return new Response(JSON.stringify({ code: 'UNAUTHENTICATED' }), {
			status: 401,
			headers: { 'content-type': 'application/json' }
		});
	}
	if (locals.user.role !== 'super_admin') {
		return new Response(JSON.stringify({ code: 'FORBIDDEN' }), {
			status: 403,
			headers: { 'content-type': 'application/json' }
		});
	}

	const format = url.searchParams.get('format') === 'json' ? 'json' : 'csv';
	const action = url.searchParams.get('action')?.trim() || undefined;
	const repo = getRepository();
	const page = await repo.listAuditLogs({ action, page: 1, pageSize: 500 });

	await repo.writeAuditLog({
		actorUserId: locals.user.id,
		action: 'super_admin.audit_exported',
		entityType: 'audit_logs',
		entityId: format,
		metadata: { count: page.items.length, filterAction: action ?? null }
	});

	const stamp = new Date().toISOString().slice(0, 10);

	if (format === 'json') {
		return new Response(
			JSON.stringify(
				{
					exportedAt: new Date().toISOString(),
					total: page.items.length,
					filterAction: action ?? null,
					items: page.items
				},
				null,
				2
			),
			{
				headers: {
					'content-type': 'application/json; charset=utf-8',
					'content-disposition': `attachment; filename="nusalaju-audit-${stamp}.json"`,
					'cache-control': 'no-store'
				}
			}
		);
	}

	const header = ['id', 'created_at', 'actor_user_id', 'action', 'entity_type', 'entity_id', 'metadata']
		.map(_sanitizeCsvCell)
		.join(',');
	const rows = page.items.map((log) =>
		[
			log.id,
			log.createdAt.toISOString(),
			log.actorUserId ?? '',
			log.action,
			log.entityType,
			log.entityId,
			JSON.stringify(log.metadata)
		]
			.map(_sanitizeCsvCell)
			.join(',')
	);

	return new Response([header, ...rows].join('\n'), {
		headers: {
			'content-type': 'text/csv; charset=utf-8',
			'content-disposition': `attachment; filename="nusalaju-audit-${stamp}.csv"`,
			'cache-control': 'no-store'
		}
	});
};

// Copyright (C) 2026 Transport Reservation Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { DatabaseTableStat, SafeQueryResult } from '#lib/domain/types.ts';
import { getEnv } from '../config/env.ts';
import { checkClusterHealth, getDbRead, runLiveWriteReadProbe } from '../db/client.ts';
import type { LiveProbeResult } from '../db/types.ts';
import { AppError } from '../errors.ts';
import { getRepository } from '../repositories/index.ts';

const MAX_RESULT_ROWS = 100;
const STATEMENT_TIMEOUT_MS = 3000;

const FORBIDDEN_SQL_PATTERN =
	/\b(INSERT|UPDATE|DELETE|DROP|ALTER|TRUNCATE|CREATE|GRANT|REVOKE|COPY|CALL|DO|SET|RESET|VACUUM|ANALYZE|REINDEX|CLUSTER|LOCK|MERGE|EXECUTE|PREPARE|DEALLOCATE|LISTEN|NOTIFY|LOAD|SECURITY|INTO)\b/i;

const SENSITIVE_COLUMNS = new Set([
	'password_hash',
	'passwordhash',
	'token_hash',
	'tokenhash'
]);

export interface DatabaseActivityRow {
	pid: number;
	usename: string;
	state: string;
	waitEventType: string | null;
	waitEvent: string | null;
	durationMs: number;
	queryPreview: string;
}

export function validateReadOnlySql(rawSql: string): string {
	const cleaned = rawSql.trim().replace(/;+\s*$/, '');
	if (!cleaned || cleaned.length > 2000) {
		throw new AppError('SQL_QUERY_FORBIDDEN', 400, { reason: 'empty_or_too_long' });
	}
	// Disallow multi-statements and SQL comments that could obfuscate mutations
	if (cleaned.includes(';') || cleaned.includes('--') || cleaned.includes('/*')) {
		throw new AppError('SQL_QUERY_FORBIDDEN', 400, { reason: 'multi_statement_or_comment' });
	}
	if (!/^(SELECT|EXPLAIN|SHOW)\b/i.test(cleaned)) {
		throw new AppError('SQL_QUERY_FORBIDDEN', 400, { reason: 'read_only_prefix_required' });
	}
	if (FORBIDDEN_SQL_PATTERN.test(cleaned)) {
		throw new AppError('SQL_QUERY_FORBIDDEN', 400, { reason: 'forbidden_keyword' });
	}
	return cleaned;
}

function redactRow(row: Record<string, unknown>): Record<string, unknown> {
	const safe: Record<string, unknown> = {};
	for (const [key, value] of Object.entries(row)) {
		if (SENSITIVE_COLUMNS.has(key.toLowerCase())) {
			safe[key] = '[REDACTED]';
		} else if (value instanceof Date) {
			safe[key] = value.toISOString();
		} else if (typeof value === 'bigint') {
			safe[key] = value.toString();
		} else {
			safe[key] = value;
		}
	}
	return safe;
}

export async function getDatabaseDiagnostics(): Promise<{
	engine: 'postgres' | 'memory';
	clusterHealth: Awaited<ReturnType<typeof checkClusterHealth>>;
	tables: DatabaseTableStat[];
	totalRows: number;
}> {
	const env = getEnv();
	const repo = getRepository();
	const [clusterHealth, tables] = await Promise.all([
		checkClusterHealth(),
		repo.getTableStats()
	]);
	const totalRows = tables.reduce((acc, t) => acc + t.rowCount, 0);
	return {
		engine: env.DATA_SOURCE,
		clusterHealth,
		tables,
		totalRows
	};
}

export async function getDatabaseActivity(): Promise<{
	engine: 'postgres' | 'memory';
	connections: DatabaseActivityRow[];
}> {
	const env = getEnv();
	if (env.DATA_SOURCE !== 'postgres') {
		return {
			engine: 'memory',
			connections: []
		};
	}

	const ro = getDbRead();
	const rows = await ro.begin('READ ONLY', async (tx) => {
		await tx.unsafe(`SET LOCAL statement_timeout = '${STATEMENT_TIMEOUT_MS}ms'`);
		return await tx<
			Array<{
				pid: number;
				usename: string | null;
				state: string | null;
				wait_event_type: string | null;
				wait_event: string | null;
				duration_ms: number | null;
				query_preview: string | null;
			}>
		>`
			SELECT
				pid,
				usename,
				state,
				wait_event_type,
				wait_event,
				COALESCE(ROUND(EXTRACT(EPOCH FROM (now() - query_start)) * 1000)::int, 0) AS duration_ms,
				LEFT(REGEXP_REPLACE(COALESCE(query, ''), '\s+', ' ', 'g'), 160) AS query_preview
			FROM pg_stat_activity
			WHERE backend_type = 'client backend'
			ORDER BY (state = 'active') DESC, duration_ms DESC
			LIMIT 25
		`;
	});

	return {
		engine: 'postgres',
		connections: rows.map((r) => ({
			pid: Number(r.pid),
			usename: String(r.usename ?? 'unknown'),
			state: String(r.state ?? 'idle'),
			waitEventType: r.wait_event_type,
			waitEvent: r.wait_event,
			durationMs: Number(r.duration_ms ?? 0),
			queryPreview: String(r.query_preview ?? '')
		}))
	};
}

export async function runDatabaseLiveProbe(actorUserId: string): Promise<LiveProbeResult> {
	const result = await runLiveWriteReadProbe();
	await getRepository().writeAuditLog({
		actorUserId,
		action: 'super_admin.db_probe',
		entityType: 'database',
		entityId: getEnv().DATA_SOURCE,
		metadata: {
			ok: result.ok,
			latencyMs: result.latencyMs,
			rwNodeIp: result.rwNodeIp
		}
	});
	return result;
}

export async function executeSafeReadOnlyQuery(
	rawSql: string,
	actorUserId: string
): Promise<SafeQueryResult> {
	const sqlText = validateReadOnlySql(rawSql);
	const env = getEnv();
	const repo = getRepository();
	const start = performance.now();

	let rawRows: Record<string, unknown>[] = [];
	let truncated = false;

	if (env.DATA_SOURCE === 'postgres') {
		const ro = getDbRead();
		const rows = await ro.begin('READ ONLY', async (tx) => {
			await tx.unsafe(`SET LOCAL statement_timeout = '${STATEMENT_TIMEOUT_MS}ms'`);
			return (await tx.unsafe(sqlText)) as Record<string, unknown>[];
		});
		if (rows.length > MAX_RESULT_ROWS) {
			truncated = true;
			rawRows = rows.slice(0, MAX_RESULT_ROWS);
		} else {
			rawRows = rows;
		}
	} else {
		// Structured safe read-only table inspection for memory engine
		const match = /^SELECT\s+\*\s+FROM\s+([a-z_][a-z0-9_]*)(?:\s+LIMIT\s+(\d+))?$/i.exec(sqlText);
		if (!match || !repo.inspectMemoryTable) {
			throw new AppError('SQL_QUERY_FORBIDDEN', 400, {
				reason: 'memory_mode_requires_select_star_from_table'
			});
		}
		const tableName = match[1];
		const requestedLimit = match[2] ? Number(match[2]) : MAX_RESULT_ROWS;
		const effectiveLimit = Math.max(1, Math.min(requestedLimit, MAX_RESULT_ROWS));
		const rows = repo.inspectMemoryTable(tableName, effectiveLimit + 1);
		if (rows.length > effectiveLimit) {
			truncated = true;
			rawRows = rows.slice(0, effectiveLimit);
		} else {
			rawRows = rows;
		}
	}

	const redactedRows = rawRows.map(redactRow);
	const columns = redactedRows.length > 0 ? Object.keys(redactedRows[0]) : [];
	const durationMs = Math.round((performance.now() - start) * 10) / 10;

	await repo.writeAuditLog({
		actorUserId,
		action: 'super_admin.db_query',
		entityType: 'database',
		entityId: env.DATA_SOURCE,
		metadata: {
			queryPreview: sqlText.slice(0, 180),
			rowCount: redactedRows.length,
			durationMs
		}
	});

	return {
		columns,
		rows: redactedRows,
		rowCount: redactedRows.length,
		durationMs,
		truncated,
		engine: env.DATA_SOURCE
	};
}

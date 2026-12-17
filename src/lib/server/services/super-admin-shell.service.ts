// Copyright (C) 2026 Transport Reservation Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { getEnv } from '../config/env.ts';
import { AppError } from '../errors.ts';
import { getActiveSupportSubscriberCount } from '../realtime/support-hub.ts';
import { getRepository } from '../repositories/index.ts';
import { getRateLimitSnapshot } from '../security/rate-limit.ts';
import { getRuntimeTelemetrySnapshot } from '../telemetry/traffic.service.ts';
import { getDatabaseDiagnostics, runDatabaseLiveProbe } from './super-admin-db.service.ts';
import { runSweeperOnce } from './sweeper.service.ts';
import { getMaintenanceState } from './system-runtime.service.ts';

export interface ShellCommandResult {
	command: string;
	exitCode: number;
	output: string;
	executedAt: string;
	durationMs: number;
}

const HELP_TEXT = [
	'Nusalaju Safe Diagnostic Shell (Read-Only / Allowlisted SRE Commands)',
	'----------------------------------------------------------------------',
	'  help             Show available diagnostic commands',
	'  status           System uptime, Node runtime, storage engine, cluster health',
	'  memory           Live Node.js memory breakdown (RSS, Heap Used/Total, External)',
	'  traffic          HTTP traffic summary (total, 60s RPS, p50/p95/p99, status codes)',
	'  routes           Top 10 normalized routes with request counts, p95, and errors',
	'  db stats         Database tables and live row counts',
	'  probe            Execute live database write-read health probe',
	'  sessions         Active authenticated sessions summary by role',
	'  sse              Active CS Live Chat SSE subscriber count',
	'  ratelimit        Live rate-limiter buckets and total blocked requests',
	'  maintenance      Current Maintenance Mode state and announcement',
	'  env              Safe runtime configuration (all secrets strictly redacted)',
	'  sweeper run      Execute booking & CS session expiry sweeper immediately',
	'  audit tail [n]   Show latest n (1..25, default 10) security audit events',
	'  clear            Clear local terminal output buffer'
].join('\n');

function fmtMb(bytes: number): string {
	return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

/**
 * Strictly allowlisted internal diagnostic command dispatcher.
 * NEVER spawns OS shells (`sh -c`, `child_process.exec`) to eliminate RCE risk.
 */
export async function executeSafeShellCommand(
	rawCommand: string,
	actorUserId: string
): Promise<ShellCommandResult> {
	const trimmed = rawCommand.trim().replace(/\s+/g, ' ');
	if (!trimmed || trimmed.length > 120) {
		throw new AppError('SHELL_COMMAND_UNKNOWN', 400);
	}

	const start = performance.now();
	const lower = trimmed.toLowerCase();
	const repo = getRepository();
	let output = '';
	let exitCode = 0;

	if (lower === 'help' || lower === '?') {
		output = HELP_TEXT;
	} else if (lower === 'status' || lower === 'health') {
		const env = getEnv();
		const snap = getRuntimeTelemetrySnapshot();
		const db = await getDatabaseDiagnostics();
		const maint = getMaintenanceState();
		output = [
			`app_version      : ${env.APP_VERSION}`,
			`node_version     : ${snap.nodeVersion}`,
			`uptime_seconds   : ${snap.uptimeSeconds}s (started ${snap.startedAt})`,
			`storage_engine   : ${db.engine}`,
			`cluster_status   : ${db.clusterHealth.ok ? 'OK' : 'DEGRADED'} (${db.clusterHealth.mode})`,
			`maintenance_mode : ${maint.enabled ? 'ENABLED (503 active)' : 'OFF'}`,
			`event_loop_p95   : ${snap.eventLoopLagMs.p95} ms (max ${snap.eventLoopLagMs.max} ms)`,
			`total_db_rows    : ${db.totalRows}`,
			`active_sse       : ${getActiveSupportSubscriberCount()}`
		].join('\n');
	} else if (lower === 'memory') {
		const snap = getRuntimeTelemetrySnapshot();
		const heapPct =
			snap.memory.heapTotalBytes > 0
				? ((snap.memory.heapUsedBytes / snap.memory.heapTotalBytes) * 100).toFixed(1)
				: '0.0';
		output = [
			`rss              : ${fmtMb(snap.memory.rssBytes)}`,
			`heap_used        : ${fmtMb(snap.memory.heapUsedBytes)} (${heapPct}%)`,
			`heap_total       : ${fmtMb(snap.memory.heapTotalBytes)}`,
			`external         : ${fmtMb(snap.memory.externalBytes)}`
		].join('\n');
	} else if (lower === 'traffic') {
		const { http } = getRuntimeTelemetrySnapshot();
		const lines = [
			`total_requests   : ${http.totalRequests}`,
			`last_60s         : ${http.requestsLast60s} req (${http.rpsLast60s} req/s)`,
			`status_codes     : 2xx=${http.status2xx}  3xx=${http.status3xx}  4xx=${http.status4xx}  5xx=${http.status5xx}`,
			`latency_ms       : avg=${http.latencyMs.avg}  p50=${http.latencyMs.p50}  p95=${http.latencyMs.p95}  p99=${http.latencyMs.p99}`
		];
		if (http.topRoutes.length > 0) {
			lines.push('', 'top_routes:');
			for (const r of http.topRoutes.slice(0, 5)) {
				lines.push(`  ${r.route.padEnd(32)} count=${r.count}  p95=${r.p95Ms}ms  err=${r.errors}`);
			}
		}
		output = lines.join('\n');
	} else if (lower === 'routes') {
		const { http } = getRuntimeTelemetrySnapshot();
		if (http.topRoutes.length === 0) {
			output = '(no HTTP routes recorded yet)';
		} else {
			output = http.topRoutes
				.map(
					(r) =>
						`${r.route.padEnd(34)} req=${String(r.count).padStart(5)}  avg=${String(r.avgMs).padStart(6)}ms  p95=${String(r.p95Ms).padStart(6)}ms  err=${r.errors}`
				)
				.join('\n');
		}
	} else if (lower === 'db stats') {
		const db = await getDatabaseDiagnostics();
		const lines = [`engine=${db.engine}  tables=${db.tables.length}  total_rows=${db.totalRows}`, ''];
		for (const t of db.tables) {
			const sz = t.totalBytes != null ? `  size=${(t.totalBytes / 1024).toFixed(1)}KB` : '';
			lines.push(`  ${t.tableName.padEnd(20)} rows=${String(t.rowCount).padStart(6)}${sz}`);
		}
		output = lines.join('\n');
	} else if (lower === 'probe') {
		const probe = await runDatabaseLiveProbe(actorUserId);
		output = [
			`probe_ok         : ${probe.ok}`,
			`rw_node_ip       : ${probe.rwNodeIp ?? 'in-memory'}`,
			`latency_ms       : ${probe.latencyMs} ms`,
			`timestamp        : ${new Date().toISOString()}`
		].join('\n');
	} else if (lower === 'sessions') {
		const list = await repo.listActiveSessions(200);
		const counts: Record<string, number> = { super_admin: 0, admin: 0, staff: 0, customer: 0 };
		for (const s of list) {
			counts[s.userRole] = (counts[s.userRole] ?? 0) + 1;
		}
		output = [
			`active_sessions  : ${list.length}`,
			`by_role          : super_admin=${counts.super_admin}  admin=${counts.admin}  staff=${counts.staff}  customer=${counts.customer}`
		].join('\n');
	} else if (lower === 'sse') {
		output = `active_support_sse_subscribers : ${getActiveSupportSubscriberCount()}`;
	} else if (lower === 'ratelimit') {
		const snap = getRateLimitSnapshot();
		const lines = [
			`active_buckets   : ${snap.activeBucketCount}`,
			`total_blocked    : ${snap.totalBlocked}`
		];
		if (snap.buckets.length > 0) {
			lines.push('', 'top_buckets:');
			for (const b of snap.buckets.slice(0, 10)) {
				lines.push(
					`  ${b.key.padEnd(36)} hits=${b.hits}/${b.limit}  ttl=${b.expiresInSeconds}s  throttled=${b.isThrottled}`
				);
			}
		}
		output = lines.join('\n');
	} else if (lower === 'maintenance') {
		const m = getMaintenanceState();
		output = [
			`enabled          : ${m.enabled}`,
			`updated_at       : ${m.updatedAt ?? 'never'}`,
			`updated_by       : ${m.updatedByEmail ?? '-'}`,
			`message_id       : ${m.messageId}`,
			`message_en       : ${m.messageEn}`
		].join('\n');
	} else if (lower === 'env') {
		const env = getEnv();
		output = [
			`NODE_ENV                         = ${env.NODE_ENV}`,
			`DATA_SOURCE                      = ${env.DATA_SOURCE}`,
			`APP_VERSION                      = ${env.APP_VERSION}`,
			`APP_TIMEZONE                     = ${env.APP_TIMEZONE}`,
			`DEFAULT_LOCALE                   = ${env.DEFAULT_LOCALE}`,
			`SUPPORT_QUEUE_TIMEOUT_MINUTES    = ${env.SUPPORT_QUEUE_TIMEOUT_MINUTES}`,
			`SUPPORT_RESOLVE_TIMEOUT_MINUTES  = ${env.SUPPORT_RESOLVE_TIMEOUT_MINUTES}`,
			`SUPPORT_TAKEOVER_ESCALATION_SEC  = ${env.SUPPORT_TAKEOVER_ESCALATION_SECONDS}`,
			`SESSION_SECRET                   = [REDACTED]`,
			`DATABASE_URL                     = [REDACTED]`,
			`DATABASE_READ_URL                = [REDACTED]`
		].join('\n');
	} else if (lower === 'sweeper run') {
		const swept = await runSweeperOnce();
		output = `sweeper_completed : expired_items=${swept}`;
	} else if (/^audit tail(?:\s+(\d+))?$/.test(lower)) {
		const m = /^audit tail(?:\s+(\d+))?$/.exec(lower);
		const n = Math.max(1, Math.min(m?.[1] ? Number(m[1]) : 10, 25));
		const page = await repo.listAuditLogs({ page: 1, pageSize: n });
		if (page.items.length === 0) {
			output = '(no audit log entries)';
		} else {
			output = page.items
				.map(
					(log) =>
						`${log.createdAt.toISOString()}  ${log.action.padEnd(28)}  ${log.entityType}:${log.entityId}`
				)
				.join('\n');
		}
	} else {
		exitCode = 127;
		output = `Command not allowed or unknown: "${trimmed}". Type "help" for allowlisted commands.`;
	}

	const durationMs = Math.round((performance.now() - start) * 10) / 10;

	await repo.writeAuditLog({
		actorUserId,
		action: 'super_admin.shell_exec',
		entityType: 'system_shell',
		entityId: lower.split(' ')[0] ?? 'unknown',
		metadata: { command: trimmed.slice(0, 120), exitCode, durationMs }
	});

	return {
		command: trimmed,
		exitCode,
		output,
		executedAt: new Date().toISOString(),
		durationMs
	};
}

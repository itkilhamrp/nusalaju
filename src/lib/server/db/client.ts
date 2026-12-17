// Copyright (C) 2026 Nusalaju Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import postgres, { type Sql } from 'postgres';
import { randomUUID } from 'node:crypto';
import { getEnv } from '../config/env.ts';
import { logger } from '../logger.ts';
import { withRetry } from './retry.ts';
import type { ClusterHealthResult, LiveProbeResult } from './types.ts';

let writePool: Sql | null = null;
let readPool: Sql | null = null;

function createPool(url: string): Sql {
	const env = getEnv();
	return postgres(url, {
		prepare: env.DB_PREPARE,
		max: env.DB_POOL_MAX,
		connect_timeout: env.DB_CONNECT_TIMEOUT,
		idle_timeout: env.DB_IDLE_TIMEOUT,
		max_lifetime: env.DB_MAX_LIFETIME
	});
}

export function getDbWrite(): Sql {
	const env = getEnv();
	if (env.DATA_SOURCE !== 'postgres' || !env.DATABASE_URL) {
		throw new Error('PostgreSQL write pool requested while DATA_SOURCE is not postgres');
	}
	if (!writePool) {
		writePool = createPool(env.DATABASE_URL);
	}
	return writePool;
}

export function getDbRead(): Sql {
	const env = getEnv();
	if (env.DATA_SOURCE !== 'postgres' || !env.DATABASE_URL) {
		throw new Error('PostgreSQL read pool requested while DATA_SOURCE is not postgres');
	}
	if (!env.DATABASE_URL_RO || env.DATABASE_URL_RO === env.DATABASE_URL) {
		return getDbWrite();
	}
	if (!readPool) {
		readPool = createPool(env.DATABASE_URL_RO);
	}
	return readPool;
}

/**
 * Executes a read-only query against dbRead with automatic fallback to dbWrite
 * if the RO pool is unavailable or unreachable.
 */
export async function queryReadWithFallback<T>(fn: (sql: Sql) => Promise<T>): Promise<T> {
	const ro = getDbRead();
	const rw = getDbWrite();
	if (ro === rw) {
		return withRetry(() => fn(rw));
	}
	try {
		return await withRetry(() => fn(ro), { maxAttempts: 2 });
	} catch (err) {
		logger.warn('RO database pool failed; falling back to RW pool', { error: err });
		return withRetry(() => fn(rw));
	}
}

export async function closeDbPools(): Promise<void> {
	const tasks: Promise<void>[] = [];
	if (writePool) {
		tasks.push(writePool.end({ timeout: 5 }));
		writePool = null;
	}
	if (readPool) {
		tasks.push(readPool.end({ timeout: 5 }));
		readPool = null;
	}
	await Promise.allSettled(tasks);
}

export async function checkClusterHealth(): Promise<ClusterHealthResult> {
	const env = getEnv();
	const started = Date.now();
	const timestamp = new Date().toISOString();

	if (env.DATA_SOURCE === 'memory') {
		return {
			ok: true,
			schemaReady: true,
			mode: 'memory-dev',
			rwNodeIp: null,
			rwIsReplica: null,
			roNodeIp: null,
			roIsReplica: null,
			latencyMs: Date.now() - started,
			version: env.APP_VERSION,
			timestamp
		};
	}

	const isHaSplit = Boolean(env.DATABASE_URL_RO && env.DATABASE_URL_RO !== env.DATABASE_URL);
	const mode: 'ha-split' | 'single' = isHaSplit ? 'ha-split' : 'single';

	try {
		const rw = getDbWrite();
		const [rwRow] = await rw<
			Array<{ ip: string | null; is_replica: boolean; schema_ready: boolean }>
		>`
			SELECT
				host(inet_server_addr()) AS ip,
				pg_is_in_recovery() AS is_replica,
				(
					to_regclass('public.users') IS NOT NULL
					AND to_regclass('public.bookings') IS NOT NULL
				) AS schema_ready
		`;
		const schemaReady = Boolean(rwRow?.schema_ready);
		if (!schemaReady) {
			logger.warn('PostgreSQL connected but core schema tables are missing; run migrations');
		}

		let roNodeIp = rwRow?.ip ?? null;
		let roIsReplica: boolean | null = rwRow?.is_replica ?? null;

		if (isHaSplit) {
			try {
				const ro = getDbRead();
				const [roRow] = await ro<Array<{ ip: string | null; is_replica: boolean }>>`
					SELECT host(inet_server_addr()) AS ip, pg_is_in_recovery() AS is_replica
				`;
				roNodeIp = roRow?.ip ?? null;
				roIsReplica = roRow?.is_replica ?? null;
			} catch (roErr) {
				logger.warn('RO health probe failed; RW remains healthy', { error: roErr });
				roNodeIp = null;
				roIsReplica = null;
			}
		}

		return {
			ok: schemaReady,
			schemaReady,
			mode,
			rwNodeIp: rwRow?.ip ?? null,
			rwIsReplica: rwRow?.is_replica ?? null,
			roNodeIp,
			roIsReplica,
			latencyMs: Date.now() - started,
			version: env.APP_VERSION,
			timestamp
		};
	} catch (err) {
		logger.error('RW health check failed', { error: err });
		return {
			ok: false,
			schemaReady: false,
			mode,
			rwNodeIp: null,
			rwIsReplica: null,
			roNodeIp: null,
			roIsReplica: null,
			latencyMs: Date.now() - started,
			version: env.APP_VERSION,
			timestamp
		};
	}
}

export async function runLiveWriteReadProbe(): Promise<LiveProbeResult> {
	const env = getEnv();
	const started = Date.now();
	const probeId = randomUUID();

	if (env.DATA_SOURCE === 'memory') {
		return {
			ok: true,
			rwNodeIp: '127.0.0.1 (memory-dev)',
			latencyMs: Date.now() - started,
			probeId
		};
	}

	const rw = getDbWrite();
	const ip = await rw.begin(async (tx) => {
		await tx`INSERT INTO health_probe (id, payload) VALUES (${probeId}::uuid, ${'live-probe'})`;
		const [readBack] = await tx<Array<{ id: string; ip: string | null }>>`
			SELECT id::text AS id, host(inet_server_addr()) AS ip
			FROM health_probe
			WHERE id = ${probeId}::uuid
		`;
		if (!readBack) {
			throw new Error('Probe row not found after insert');
		}
		await tx`DELETE FROM health_probe WHERE created_at < now() - interval '1 day'`;
		return readBack.ip;
	});

	return {
		ok: true,
		rwNodeIp: ip,
		latencyMs: Date.now() - started,
		probeId
	};
}

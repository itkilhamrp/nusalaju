// Copyright (C) 2026 Nusalaju Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import postgres from 'postgres';
import { getEnv } from '../config/env.ts';
import { logger } from '../logger.ts';

const MIGRATION_LOCK_KEY = 928374651928374n;

const TRANSIENT_PG_CODES = new Set([
	'57P03', // cannot_connect_now (database system is starting up)
	'08000', // connection_exception
	'08003', // connection_does_not_exist
	'08006', // connection_failure
	'25006', // read_only_sql_transaction (Patroni switchover in progress)
	'57P01', // admin_shutdown
	'57P02' // crash_shutdown
]);

const TRANSIENT_NODE_CODES = new Set([
	'ECONNREFUSED',
	'ECONNRESET',
	'ETIMEDOUT',
	'EHOSTUNREACH',
	'ENETUNREACH',
	'EAI_AGAIN'
]);

export function isTransientMigrationError(err: unknown): boolean {
	if (!err || typeof err !== 'object') return false;
	const code = 'code' in err && typeof (err as { code?: unknown }).code === 'string'
		? (err as { code: string }).code
		: '';
	if (TRANSIENT_PG_CODES.has(code) || TRANSIENT_NODE_CODES.has(code)) {
		return true;
	}
	const message = 'message' in err && typeof (err as { message?: unknown }).message === 'string'
		? (err as { message: string }).message
		: '';
	return /ECONNREFUSED|ECONNRESET|ETIMEDOUT|CONNECT_TIMEOUT|CONNECTION_ENDED|starting up|read-only transaction/i.test(
		message
	);
}

export async function runMigrations(databaseUrl?: string, migrationsDir?: string): Promise<string[]> {
	const env = getEnv();
	const url = databaseUrl ?? env.DATABASE_URL;
	if (!url) {
		throw new Error('DATABASE_URL is required to run migrations.');
	}
	const dir = migrationsDir ?? path.join(process.cwd(), 'migrations');
	const files = fs
		.readdirSync(dir)
		.filter((f) => /^\d+_[a-z0-9_-]+\.sql$/i.test(f))
		.sort((a, b) => a.localeCompare(b));

	const sql = postgres(url, {
		prepare: false,
		max: 1,
		connect_timeout: env.DB_CONNECT_TIMEOUT,
		idle_timeout: 10
	});

	const appliedNow: string[] = [];

	try {
		await sql.begin(async (tx) => {
			await tx`SELECT pg_advisory_xact_lock(${MIGRATION_LOCK_KEY.toString()}::bigint)`;
			await tx`
				CREATE TABLE IF NOT EXISTS schema_migrations (
					filename text PRIMARY KEY,
					checksum text NOT NULL,
					applied_at timestamptz NOT NULL DEFAULT now()
				)
			`;

			const existingRows = await tx<Array<{ filename: string; checksum: string }>>`
				SELECT filename, checksum FROM schema_migrations ORDER BY filename ASC
			`;
			const existingMap = new Map(existingRows.map((r) => [r.filename, r.checksum]));

			for (const filename of files) {
				const fullPath = path.join(dir, filename);
				const content = fs.readFileSync(fullPath, 'utf8');
				const checksum = createHash('sha256').update(content).digest('hex');

				const prevChecksum = existingMap.get(filename);
				if (prevChecksum !== undefined) {
					if (prevChecksum !== checksum) {
						throw new Error(
							`Migration checksum mismatch for already-applied file "${filename}". Never edit applied migrations; add a new migration file instead.`
						);
					}
					continue;
				}

				await tx.unsafe(content);
				await tx`
					INSERT INTO schema_migrations (filename, checksum)
					VALUES (${filename}, ${checksum})
				`;
				appliedNow.push(filename);
			}
		});
	} finally {
		await sql.end({ timeout: 5 });
	}

	return appliedNow;
}

export interface StartupMigrationRetryOptions {
	maxAttempts?: number;
	baseDelayMs?: number;
	runner?: (databaseUrl?: string, migrationsDir?: string) => Promise<string[]>;
	sleepFn?: (ms: number) => Promise<void>;
}

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export async function runStartupMigrationsWithRetry(
	databaseUrl?: string,
	options: StartupMigrationRetryOptions = {}
): Promise<string[]> {
	const maxAttempts = Math.max(1, options.maxAttempts ?? 5);
	const baseDelayMs = Math.max(0, options.baseDelayMs ?? 2000);
	const runner = options.runner ?? runMigrations;
	const sleepFn = options.sleepFn ?? defaultSleep;

	let lastError: unknown;
	for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
		try {
			return await runner(databaseUrl);
		} catch (err) {
			lastError = err;
			const transient = isTransientMigrationError(err);
			if (!transient || attempt >= maxAttempts) {
				throw err;
			}
			const delayMs = baseDelayMs * attempt;
			logger.warn('Transient PostgreSQL migration error during startup; retrying', {
				attempt,
				maxAttempts,
				delayMs,
				error: err instanceof Error ? err.message : String(err)
			});
			await sleepFn(delayMs);
		}
	}

	throw lastError;
}

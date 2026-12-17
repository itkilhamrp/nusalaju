// Copyright (C) 2026 Transport Reservation Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import postgres from 'postgres';
import { getEnv } from '../src/lib/server/config/env.ts';

const MIGRATION_LOCK_KEY = 928374651928374n;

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

const isDirectRun =
	typeof process.argv[1] === 'string' &&
	(process.argv[1].endsWith('migrate.ts') || process.argv[1].endsWith('migrate.mjs'));

if (isDirectRun) {
	runMigrations()
		.then((applied) => {
			if (applied.length === 0) {
				console.log('Migrations up to date (0 new migrations applied).');
			} else {
				console.log(`Applied ${applied.length} migration(s): ${applied.join(', ')}`);
			}
			process.exit(0);
		})
		.catch((err) => {
			console.error('Migration failed:', err instanceof Error ? err.message : String(err));
			process.exit(1);
		});
}

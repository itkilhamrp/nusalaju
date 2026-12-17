// Copyright (C) 2026 Nusalaju Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
	isTransientMigrationError,
	runStartupMigrationsWithRetry
} from '#lib/server/db/migrations.ts';
import { extractVersionNotes } from '../../scripts/extract-changelog.mjs';

describe('v1.0.23 Startup Migrations Wiring & Schema-Aware Health Check', () => {
	it('wires runStartupMigrationsWithRetry in hooks.server.ts before starting sweeper', () => {
		const hooks = readFileSync('src/hooks.server.ts', 'utf-8');
		expect(hooks).toContain("import { runStartupMigrationsWithRetry } from '#lib/server/db/migrations.ts'");
		expect(hooks).toContain("env.DATA_SOURCE === 'postgres' && env.RUN_MIGRATIONS_ON_START");
		expect(hooks).toContain('await runStartupMigrationsWithRetry(env.DATABASE_URL)');

		const migrateIdx = hooks.indexOf('await runStartupMigrationsWithRetry(env.DATABASE_URL)');
		const sweeperIdx = hooks.indexOf('startSweeper(30_000)');
		expect(migrateIdx).toBeGreaterThan(-1);
		expect(sweeperIdx).toBeGreaterThan(migrateIdx);
	});

	it('retries transient startup migration errors and fails fast on permanent errors', async () => {
		expect(isTransientMigrationError({ code: 'ECONNREFUSED', message: 'connect ECONNREFUSED' })).toBe(true);
		expect(isTransientMigrationError({ code: '57P03', message: 'database system is starting up' })).toBe(true);
		expect(isTransientMigrationError({ code: '25006', message: 'cannot execute in a read-only transaction' })).toBe(true);
		expect(isTransientMigrationError(new Error('Migration checksum mismatch for already-applied file'))).toBe(false);

		let attempts = 0;
		const delays: number[] = [];
		const applied = await runStartupMigrationsWithRetry('postgres://demo@127.0.0.1:5432/nusalaju_db', {
			maxAttempts: 4,
			baseDelayMs: 100,
			sleepFn: async (ms) => {
				delays.push(ms);
			},
			runner: async () => {
				attempts += 1;
				if (attempts < 3) {
					const err = Object.assign(new Error('connect ECONNREFUSED'), { code: 'ECONNREFUSED' });
					throw err;
				}
				return ['001_init.sql', '006_super_admin_role.sql'];
			}
		});
		expect(attempts).toBe(3);
		expect(delays).toEqual([100, 200]);
		expect(applied).toEqual(['001_init.sql', '006_super_admin_role.sql']);

		let permAttempts = 0;
		await expect(
			runStartupMigrationsWithRetry('postgres://demo@127.0.0.1:5432/nusalaju_db', {
				maxAttempts: 4,
				baseDelayMs: 50,
				sleepFn: async () => {},
				runner: async () => {
					permAttempts += 1;
					throw new Error('Migration checksum mismatch for already-applied file "001_init.sql"');
				}
			})
		).rejects.toThrow(/checksum mismatch/i);
		expect(permAttempts).toBe(1);
	});

	it('verifies schema readiness in checkClusterHealth and exposes privileged health details to super_admin', () => {
		const client = readFileSync('src/lib/server/db/client.ts', 'utf-8');
		expect(client).toContain("to_regclass('public.users') IS NOT NULL");
		expect(client).toContain("to_regclass('public.bookings') IS NOT NULL");
		expect(client).toContain('ok: schemaReady');

		const healthRoute = readFileSync('src/routes/api/health/+server.ts', 'utf-8');
		expect(healthRoute).toContain("locals.user?.role === 'super_admin'");
		expect(healthRoute).toContain('schemaReady: health.schemaReady');

		const troubleshooting = readFileSync('docs/TROUBLESHOOTING.md', 'utf-8');
		expect(troubleshooting).toContain('relation "users" does not exist');

		const changelog = readFileSync('CHANGELOG.md', 'utf-8');
		const notes = extractVersionNotes(changelog, 'v1.0.23');
		expect(notes).not.toBeNull();
		expect(notes).toContain('## [1.0.23]');
		expect(notes).toContain('RUN_MIGRATIONS_ON_START');
	});
});

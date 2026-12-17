// Copyright (C) 2026 Transport Reservation Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';
import { getRepository, resetRepositoryCache } from '#lib/server/repositories/index.ts';
import {
	checkRateLimit,
	clearAllRateLimitBuckets,
	clearRateLimitBucket,
	getRateLimitSnapshot,
	resetRateLimitsForTesting
} from '#lib/server/security/rate-limit.ts';
import {
	getDatabaseActivity,
	runDatabaseLiveProbe
} from '#lib/server/services/super-admin-db.service.ts';
import { executeSafeShellCommand } from '#lib/server/services/super-admin-shell.service.ts';
import {
	buildMaintenanceResponse,
	getMaintenanceState,
	resetMaintenanceStateForTest,
	setMaintenanceState
} from '#lib/server/services/system-runtime.service.ts';
import { _sanitizeCsvCell } from '../../src/routes/api/super-admin/audit/export/+server.ts';

describe('v1.0.18 Traveloka /search Full-Bleed Fix & Super Admin Pro Upgrade', () => {
	beforeEach(() => {
		resetRepositoryCache();
		resetRateLimitsForTesting();
		resetMaintenanceStateForTest();
	});

	it('keeps full-bleed layout on both / and /search and removes slideshow indicators', () => {
		const appShell = readFileSync('src/lib/components/ui/AppShell.svelte', 'utf-8');
		expect(appShell).toContain("pathname === '/' || pathname === '/search'");
		expect(appShell).toContain('v1.0.19');

		const hero = readFileSync('src/lib/components/landing/LandingHeroSearch.svelte', 'utf-8');
		expect(hero).not.toContain('togglePause');
		expect(hero).not.toContain('selectSlide');
		expect(hero).not.toContain('heroSelectSlide');
		expect(hero).toContain('prefers-reduced-motion: reduce');
	});

	it('manages Maintenance Mode state and returns 503 with Retry-After for HTML and JSON', async () => {
		expect(getMaintenanceState().enabled).toBe(false);
		setMaintenanceState({
			enabled: true,
			messageId: 'Pemeliharaan darurat 10 menit.',
			messageEn: 'Emergency 10-minute maintenance.',
			updatedByEmail: 'superadmin@demo.test'
		});
		expect(getMaintenanceState().enabled).toBe(true);

		const htmlRes = buildMaintenanceResponse('id', true);
		expect(htmlRes.status).toBe(503);
		expect(htmlRes.headers.get('retry-after')).toBe('300');
		expect(await htmlRes.text()).toContain('Pemeliharaan darurat 10 menit.');

		const jsonRes = buildMaintenanceResponse('en', false);
		expect(jsonRes.status).toBe(503);
		const body = await jsonRes.json();
		expect(body.code).toBe('MAINTENANCE_MODE');
		expect(body.message).toBe('Emergency 10-minute maintenance.');
	});

	it('inspects and clears live Rate Limiter buckets', () => {
		checkRateLimit('login:10.0.0.1', 2, 60_000);
		checkRateLimit('login:10.0.0.1', 2, 60_000);
		const third = checkRateLimit('login:10.0.0.1', 2, 60_000);
		expect(third.allowed).toBe(false);

		const snap = getRateLimitSnapshot();
		expect(snap.activeBucketCount).toBe(1);
		expect(snap.totalBlocked).toBe(1);
		expect(snap.buckets[0].isThrottled).toBe(true);

		expect(clearRateLimitBucket('login:10.0.0.1')).toBe(true);
		expect(getRateLimitSnapshot().activeBucketCount).toBe(0);

		checkRateLimit('api:10.0.0.2', 5, 60_000);
		expect(clearAllRateLimitBuckets()).toBe(1);
		expect(getRateLimitSnapshot().activeBucketCount).toBe(0);
	});

	it('supports DB activity inspection, live probe, and new Safe Shell SRE commands', async () => {
		const repo = getRepository();
		const sa = await repo.findUserByEmail('superadmin@demo.test');
		expect(sa).toBeTruthy();

		const act = await getDatabaseActivity();
		expect(act.engine).toBe('memory');
		expect(Array.isArray(act.connections)).toBe(true);

		const probe = await runDatabaseLiveProbe(sa!.id);
		expect(probe.ok).toBe(true);

		const rlShell = await executeSafeShellCommand('ratelimit', sa!.id);
		expect(rlShell.exitCode).toBe(0);
		expect(rlShell.output).toContain('active_buckets');

		const maintShell = await executeSafeShellCommand('maintenance', sa!.id);
		expect(maintShell.exitCode).toBe(0);
		expect(maintShell.output).toContain('enabled          : false');

		const probeShell = await executeSafeShellCommand('probe', sa!.id);
		expect(probeShell.exitCode).toBe(0);
		expect(probeShell.output).toContain('probe_ok         : true');
	});

	it('mitigates OWASP CSV Formula Injection in audit exports', () => {
		expect(_sanitizeCsvCell('=CMD|"/C calc"!A0')).toBe('"\'=CMD|""/C calc""!A0"');
		expect(_sanitizeCsvCell('+1+1')).toBe('"\'+1+1"');
		expect(_sanitizeCsvCell('-2+3')).toBe('"\'-2+3"');
		expect(_sanitizeCsvCell('@SUM(A1:A2)')).toBe('"\'@SUM(A1:A2)"');
		expect(_sanitizeCsvCell('normal_action')).toBe('"normal_action"');
	});
});

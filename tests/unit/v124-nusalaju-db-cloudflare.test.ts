// Copyright (C) 2026 Nusalaju Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { getClientIp } from '#lib/server/security/rate-limit.ts';
import { extractVersionNotes } from '../../scripts/extract-changelog.mjs';

describe('v1.0.24 nusalaju_db Unification & Cloudflare Tunnel Readiness', () => {
	it('uses nusalaju_db and nusalaju_db_ro across env templates and core docs with zero app_db leftovers in env files', () => {
		const patroniEnv = readFileSync('deploy/podman/.env.patroni-ha.example', 'utf-8');
		const universalEnv = readFileSync('deploy/podman/.env.universal.example', 'utf-8');
		const configDoc = readFileSync('docs/CONFIGURATION.md', 'utf-8');
		const archDoc = readFileSync('docs/ARCHITECTURE.md', 'utf-8');
		const deployDoc = readFileSync('docs/DEPLOYMENT.md', 'utf-8');

		expect(patroniEnv).toContain('/nusalaju_db');
		expect(patroniEnv).toContain('/nusalaju_db_ro');
		expect(patroniEnv).not.toContain('app_db');
		expect(patroniEnv).toContain('PROTOCOL_HEADER=x-forwarded-proto');
		expect(patroniEnv).toContain('HOST_HEADER=x-forwarded-host');
		expect(patroniEnv).toContain('ADDRESS_HEADER=cf-connecting-ip');

		expect(universalEnv).toContain('/nusalaju_db');
		expect(universalEnv).not.toContain('app_db');
		expect(universalEnv).not.toContain('app_user');

		expect(configDoc).toContain('nusalaju_db');
		expect(configDoc).toContain('nusalaju_db_ro');
		expect(configDoc).not.toContain('app_db');
		expect(configDoc).toContain('PROTOCOL_HEADER');
		expect(configDoc).toContain('HOST_HEADER');
		expect(configDoc).toContain('ADDRESS_HEADER');

		expect(archDoc).toContain('nusalaju_db');
		expect(archDoc).toContain('nusalaju_db_ro');
		expect(archDoc).not.toContain('app_db');

		expect(deployDoc).toContain('DATABASE_URL=postgres://pgbouncer_admin:PASSWORD@192.168.130.30:6432/nusalaju_db');
		expect(deployDoc).toContain('DATABASE_URL_RO=postgres://pgbouncer_admin:PASSWORD@192.168.130.30:6432/nusalaju_db_ro');
		expect(deployDoc).toContain('docs/CLOUDFLARE-TUNNEL.md');
	});

	it('prioritizes CF-Connecting-IP over X-Forwarded-For in getClientIp() and falls back safely', () => {
		const makeEvent = (headers: Record<string, string>, clientAddress = '127.0.0.1') => ({
			request: new Request('https://nusalaju.example.com/login', { headers }),
			getClientAddress: () => clientAddress
		});

		// Cloudflare authoritative header beats spoofed X-Forwarded-For
		expect(
			getClientIp(
				makeEvent({
					'cf-connecting-ip': '203.0.113.42',
					'x-forwarded-for': '198.51.100.99, 10.0.0.1',
					'x-real-ip': '198.51.100.88'
				})
			)
		).toBe('203.0.113.42');

		// Whitespace-only CF-Connecting-IP falls back cleanly to X-Forwarded-For
		expect(
			getClientIp(
				makeEvent({
					'cf-connecting-ip': '   ',
					'x-forwarded-for': '198.51.100.77, 10.0.0.2'
				})
			)
		).toBe('198.51.100.77');

		// Falls back to X-Real-IP then getClientAddress()
		expect(getClientIp(makeEvent({ 'x-real-ip': '192.0.2.15' }))).toBe('192.0.2.15');
		expect(getClientIp(makeEvent({}, '192.168.130.35'))).toBe('192.168.130.35');
	});

	it('provides complete beginner-friendly Cloudflare Tunnel documentation and v1.0.24 changelog', () => {
		expect(existsSync('docs/CLOUDFLARE-TUNNEL.md')).toBe(true);
		const cfDoc = readFileSync('docs/CLOUDFLARE-TUNNEL.md', 'utf-8');
		expect(cfDoc).toContain('pkg.cloudflare.com/cloudflared.repo');
		expect(cfDoc).toContain('cloudflared service install');
		expect(cfDoc).toContain('127.0.0.1:3000');
		expect(cfDoc).toContain('ORIGIN=https://');
		expect(cfDoc).toContain('PROTOCOL_HEADER=x-forwarded-proto');
		expect(cfDoc).toContain('HOST_HEADER=x-forwarded-host');
		expect(cfDoc).toContain('ADDRESS_HEADER=cf-connecting-ip');
		expect(cfDoc).toContain('7844');

		const readme = readFileSync('README.md', 'utf-8');
		expect(readme).toContain('docs/CLOUDFLARE-TUNNEL.md');

		const changelog = readFileSync('CHANGELOG.md', 'utf-8');
		const notes = extractVersionNotes(changelog, 'v1.0.24');
		expect(notes).toContain('## [1.0.24]');
		expect(notes).toContain('nusalaju_db');
		expect(notes).toContain('Cloudflare Tunnel');
	});
});

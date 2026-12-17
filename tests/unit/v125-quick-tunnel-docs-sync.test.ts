// Copyright (C) 2026 Nusalaju Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { existsSync, readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { parseEnv, resetEnvCache } from '#lib/server/config/env.ts';
import { isSecureCookie } from '#lib/server/auth/session.ts';
import { extractVersionNotes } from '../../scripts/extract-changelog.mjs';

const VALID_SECRET = 'a'.repeat(64);
const VALID_DB = 'postgres://pgbouncer_admin:secret@192.168.130.30:6432/nusalaju_db';

describe('v1.0.26 Quick Tunnel Dynamic Proxy Origin & 17-Doc Sync', () => {
	const prevOrigin = process.env.ORIGIN;
	const prevProto = process.env.PROTOCOL_HEADER;
	const prevHost = process.env.HOST_HEADER;

	afterEach(() => {
		if (prevOrigin === undefined) delete process.env.ORIGIN;
		else process.env.ORIGIN = prevOrigin;
		if (prevProto === undefined) delete process.env.PROTOCOL_HEADER;
		else process.env.PROTOCOL_HEADER = prevProto;
		if (prevHost === undefined) delete process.env.HOST_HEADER;
		else process.env.HOST_HEADER = prevHost;
		resetEnvCache();
	});

	it('allows production startup without ORIGIN when PROTOCOL_HEADER and HOST_HEADER are configured (Quick Tunnel)', () => {
		const env = parseEnv({
			NODE_ENV: 'production',
			DATA_SOURCE: 'postgres',
			DATABASE_URL: VALID_DB,
			SESSION_SECRET: VALID_SECRET,
			PROTOCOL_HEADER: 'x-forwarded-proto',
			HOST_HEADER: 'x-forwarded-host',
			ADDRESS_HEADER: 'cf-connecting-ip'
		});
		expect(env.ORIGIN).toBeUndefined();
		expect(env.PROTOCOL_HEADER).toBe('x-forwarded-proto');
		expect(env.HOST_HEADER).toBe('x-forwarded-host');
		expect(env.ADDRESS_HEADER).toBe('cf-connecting-ip');

		expect(() =>
			parseEnv({
				NODE_ENV: 'production',
				DATA_SOURCE: 'postgres',
				DATABASE_URL: VALID_DB,
				SESSION_SECRET: VALID_SECRET
			})
		).toThrow(/ORIGIN/);
	});

	it('detects Secure cookies dynamically from request URL when ORIGIN is unset', () => {
		delete process.env.ORIGIN;
		process.env.PROTOCOL_HEADER = 'x-forwarded-proto';
		process.env.HOST_HEADER = 'x-forwarded-host';
		resetEnvCache();

		expect(isSecureCookie(new URL('https://random-demo.trycloudflare.com/login'))).toBe(true);
		expect(isSecureCookie(new URL('http://127.0.0.1:3000/login'))).toBe(false);
		expect(isSecureCookie()).toBe(false);
	});

	it('synchronizes all 17 Markdown docs to v1.0.26 and documents Quick Tunnel (no-login) + Named Tunnel', () => {
		const all17Docs = [
			'README.md',
			'CHANGELOG.md',
			'AGENTS.md',
			'CLAUDE.md',
			'.github/copilot-instructions.md',
			'ATTRIBUTION.md',
			'SECURITY.md',
			'docs/ARCHITECTURE.md',
			'docs/CHECKLIST.md',
			'docs/CLOUDFLARE-TUNNEL.md',
			'docs/CONFIGURATION.md',
			'docs/CONVENTIONS.md',
			'docs/DEPLOYMENT.md',
			'docs/DEVELOPMENT.md',
			'docs/TROUBLESHOOTING.md',
			'docs/UPDATING.md',
			'docs/USER-GUIDE.md'
		];
		for (const file of all17Docs) {
			expect(existsSync(file), `Missing doc: ${file}`).toBe(true);
		}

		for (const versionedDoc of [
			'README.md',
			'SECURITY.md',
			'docs/ARCHITECTURE.md',
			'docs/USER-GUIDE.md',
			'docs/DEVELOPMENT.md',
			'docs/DEPLOYMENT.md',
			'docs/CLOUDFLARE-TUNNEL.md',
			'docs/CONFIGURATION.md',
			'docs/CHECKLIST.md'
		]) {
			const content = readFileSync(versionedDoc, 'utf-8');
			expect(content, `${versionedDoc} must reference v1.0.26`).toContain('v1.0.26');
		}

		const cfDoc = readFileSync('docs/CLOUDFLARE-TUNNEL.md', 'utf-8');
		expect(cfDoc).toContain('Quick Tunnel');
		expect(cfDoc).toContain('trycloudflare.com');
		expect(cfDoc).toContain('--allowed-mail');
		expect(cfDoc).toContain('nusalaju-quick-tunnel.service');
		expect(cfDoc).toContain('# ORIGIN=');
		expect(cfDoc).toContain('Server-Sent Events');

		const changelog = readFileSync('CHANGELOG.md', 'utf-8');
		const notes = extractVersionNotes(changelog, 'v1.0.26');
		expect(notes).toContain('## [1.0.26]');
		expect(notes).toContain('Quick Tunnel');
	});
});

// Copyright (C) 2026 Nusalaju Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
	getEffectiveRequestOrigin,
	isHttpsClientRequest,
	verifyCsrfOrigin
} from '#lib/server/security/csrf.ts';
import { isSecureCookie } from '#lib/server/auth/session.ts';
import { parseEnv } from '#lib/server/config/env.ts';
import { extractVersionNotes } from '../../scripts/extract-changelog.mjs';

const VALID_SECRET = 'b'.repeat(64);
const VALID_DB = 'postgres://pgbouncer_admin:secret@192.168.130.30:6432/nusalaju_db';

describe('v1.0.26 Dual-Access LAN HTTP + Cloudflare Tunnel HTTPS', () => {
	it('distinguishes plain LAN HTTP vs Cloudflare Tunnel HTTPS accurately', () => {
		// adapter-node defaults request.url to https:// when X-Forwarded-Proto is absent;
		// plain LAN HTTP must still be detected as HTTP (non-Secure, no HSTS).
		const lanReq = new Request('https://192.168.130.35:3000/login', {
			method: 'POST',
			headers: { host: '192.168.130.35:3000', origin: 'http://192.168.130.35:3000' }
		});
		expect(isHttpsClientRequest(lanReq)).toBe(false);
		expect(isSecureCookie(lanReq)).toBe(false);
		expect(getEffectiveRequestOrigin(lanReq)).toBe('http://192.168.130.35:3000');

		const quickTunnelReq = new Request('https://demo-acak.trycloudflare.com/login', {
			method: 'POST',
			headers: {
				host: 'demo-acak.trycloudflare.com',
				'x-forwarded-proto': 'https',
				'x-forwarded-host': 'demo-acak.trycloudflare.com',
				origin: 'https://demo-acak.trycloudflare.com'
			}
		});
		expect(isHttpsClientRequest(quickTunnelReq)).toBe(true);
		expect(isSecureCookie(quickTunnelReq)).toBe(true);
		expect(getEffectiveRequestOrigin(quickTunnelReq)).toBe('https://demo-acak.trycloudflare.com');

		const cfVisitorReq = new Request('http://127.0.0.1:3000/login', {
			method: 'POST',
			headers: {
				host: 'nusalaju.domainanda.com',
				'cf-visitor': '{"scheme":"https"}'
			}
		});
		expect(isHttpsClientRequest(cfVisitorReq)).toBe(true);
		expect(getEffectiveRequestOrigin(cfVisitorReq)).toBe('https://nusalaju.domainanda.com');
	});

	it('allows LAN HTTP, Quick Tunnel, Named Tunnel, and TRUSTED_ORIGINS while blocking cross-site CSRF', () => {
		const env = parseEnv({
			NODE_ENV: 'production',
			DATA_SOURCE: 'postgres',
			DATABASE_URL: VALID_DB,
			SESSION_SECRET: VALID_SECRET,
			ORIGIN: 'http://192.168.130.35:3000',
			PROTOCOL_HEADER: 'x-forwarded-proto',
			HOST_HEADER: 'x-forwarded-host',
			TRUSTED_ORIGINS: 'https://extra.example.com, https://backup.example.com/'
		});
		expect(env.TRUSTED_ORIGINS).toEqual([
			'https://extra.example.com',
			'https://backup.example.com'
		]);

		// 1. LAN HTTP
		expect(
			verifyCsrfOrigin(
				new Request('http://192.168.130.35:3000/login', {
					method: 'POST',
					headers: {
						host: '192.168.130.35:3000',
						origin: 'http://192.168.130.35:3000'
					}
				}),
				env
			).allowed
		).toBe(true);

		// 2. Quick Tunnel HTTPS
		expect(
			verifyCsrfOrigin(
				new Request('https://acak-123.trycloudflare.com/login', {
					method: 'POST',
					headers: {
						host: 'acak-123.trycloudflare.com',
						'x-forwarded-proto': 'https',
						'x-forwarded-host': 'acak-123.trycloudflare.com',
						origin: 'https://acak-123.trycloudflare.com'
					}
				}),
				env
			).allowed
		).toBe(true);

		// 3. Named Tunnel HTTPS
		expect(
			verifyCsrfOrigin(
				new Request('https://nusalaju.domainanda.com/login', {
					method: 'POST',
					headers: {
						host: 'nusalaju.domainanda.com',
						'x-forwarded-proto': 'https',
						'x-forwarded-host': 'nusalaju.domainanda.com',
						origin: 'https://nusalaju.domainanda.com'
					}
				}),
				env
			).allowed
		).toBe(true);

		// 4. Configured TRUSTED_ORIGINS
		expect(
			verifyCsrfOrigin(
				new Request('https://nusalaju.domainanda.com/login', {
					method: 'POST',
					headers: {
						host: 'nusalaju.domainanda.com',
						'x-forwarded-proto': 'https',
						origin: 'https://extra.example.com'
					}
				}),
				env
			).allowed
		).toBe(true);

		// 5. Cross-site CSRF attack -> BLOCKED (403)
		expect(
			verifyCsrfOrigin(
				new Request('https://nusalaju.domainanda.com/login', {
					method: 'POST',
					headers: {
						host: 'nusalaju.domainanda.com',
						'x-forwarded-proto': 'https',
						origin: 'https://evil.example'
					}
				}),
				env
			).allowed
		).toBe(false);

		// 6. Cross-site Sec-Fetch-Site without Origin -> BLOCKED (403)
		expect(
			verifyCsrfOrigin(
				new Request('https://nusalaju.domainanda.com/login', {
					method: 'POST',
					headers: {
						host: 'nusalaju.domainanda.com',
						'x-forwarded-proto': 'https',
						'sec-fetch-site': 'cross-site'
					}
				}),
				env
			).allowed
		).toBe(false);
	});

	it('documents Dual-Access mode in docs/CLOUDFLARE-TUNNEL.md and extracts v1.0.26 changelog', () => {
		const cfDoc = readFileSync('docs/CLOUDFLARE-TUNNEL.md', 'utf-8');
		expect(cfDoc).toContain('Dual-Access');
		expect(cfDoc).toContain('192.168.130.35:3000');
		expect(cfDoc).toContain('TRUSTED_ORIGINS');

		const changelog = readFileSync('CHANGELOG.md', 'utf-8');
		const notes = extractVersionNotes(changelog, 'v1.0.26');
		expect(notes).toContain('## [1.0.26]');
		expect(notes).toContain('Dual-Access');
	});
});

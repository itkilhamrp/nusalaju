// Copyright (C) 2026 Transport Reservation Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const ALL_MD_FILES = [
	'README.md',
	'AGENTS.md',
	'CLAUDE.md',
	'.github/copilot-instructions.md',
	'ATTRIBUTION.md',
	'SECURITY.md',
	'docs/ARCHITECTURE.md',
	'docs/CHECKLIST.md',
	'docs/CONFIGURATION.md',
	'docs/CONVENTIONS.md',
	'docs/DEPLOYMENT.md',
	'docs/DEVELOPMENT.md',
	'docs/TROUBLESHOOTING.md',
	'docs/UPDATING.md',
	'docs/USER-GUIDE.md'
];

describe('v1.0.19 Documentation, Podman Release + gh CLI & Bootstrap Sync', () => {
	it('verifies all 15 Markdown files exist and core version references match 1.0.19', () => {
		for (const file of ALL_MD_FILES) {
			expect(existsSync(file), `Missing doc file: ${file}`).toBe(true);
		}
		const pkg = JSON.parse(readFileSync('package.json', 'utf-8')) as { version: string; scripts: Record<string, string> };
		expect(pkg.version).toBe('1.0.19');
		expect(pkg.scripts['db:migrate']).toBeTruthy();
		expect(pkg.scripts['admin:create']).toBeTruthy();

		const containerfile = readFileSync('deploy/podman/Containerfile', 'utf-8');
		expect(containerfile).toContain('ARG APP_VERSION=v1.0.19');
		expect(containerfile).toContain('BODY_SIZE_LIMIT=6M');
		expect(containerfile).toContain('/app/data/payment-proofs');

		const quadlet = readFileSync('deploy/podman/transport-reservation.container', 'utf-8');
		expect(quadlet).toContain(':v1.0.19');
	});

	it('documents complete Build Podman Release & gh CLI workflow commands accurately', () => {
		const workflow = readFileSync('.github/workflows/build-podman-release.yml', 'utf-8');
		expect(workflow).toContain('workflow_dispatch:');
		expect(workflow).toContain('version:');

		const deployment = readFileSync('docs/DEPLOYMENT.md', 'utf-8');
		expect(deployment).toContain('gh workflow run build-podman-release.yml');
		expect(deployment).toContain('-f version=v1.0.19');
		expect(deployment).toContain('gh run watch');
		expect(deployment).toContain('gh release download v1.0.19');
		expect(deployment).toContain('node tools/create-admin.mjs --role super_admin');

		const updating = readFileSync('docs/UPDATING.md', 'utf-8');
		expect(updating).toContain('gh workflow run build-podman-release.yml');
		expect(updating).toContain('v1.0.19');
		expect(updating).not.toContain('v1.0.7');
	});

	it('keeps CONFIGURATION.md, DEVELOPMENT.md, SECURITY.md, and ARCHITECTURE.md aligned with real code', () => {
		const config = readFileSync('docs/CONFIGURATION.md', 'utf-8');
		expect(config).toContain('6M');
		expect(config).toContain('/app/data/payment-proofs');
		expect(config).toContain('SUPPORT_QUEUE_TIMEOUT_MINUTES');
		expect(config).toContain('v1.0.19');

		const dev = readFileSync('docs/DEVELOPMENT.md', 'utf-8');
		expect(dev).toContain('pnpm run db:migrate');
		expect(dev).toContain('pnpm run admin:create');
		expect(dev).toContain('superadmin@demo.test');

		const sec = readFileSync('SECURITY.md', 'utf-8');
		expect(sec).toContain('super_admin');
		expect(sec).toContain('LAST_SUPER_ADMIN');
		expect(sec).toContain('_sanitizeCsvCell');

		const arch = readFileSync('docs/ARCHITECTURE.md', 'utf-8');
		expect(arch).toContain('006_super_admin_role.sql');
		expect(arch).toContain('/super-admin/security');
	});

	it('supports --role admin|super_admin in scripts/create-admin.ts and forbids CLI --password', () => {
		const cli = readFileSync('scripts/create-admin.ts', 'utf-8');
		expect(cli).toContain("'super_admin'");
		expect(cli).toContain("arg === '--role'");
		expect(cli).toContain('Passing passwords via CLI arguments is forbidden');
	});
});

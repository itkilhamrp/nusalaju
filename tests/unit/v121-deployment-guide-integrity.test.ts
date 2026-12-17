// Copyright (C) 2026 Nusalaju Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { extractVersionNotes } from '../../scripts/extract-changelog.mjs';

describe('v1.0.23 Deployment Guide Sequential Clarity & Operational Integrity', () => {
	it('separates [LAPTOP DEV] vs [SERVER pg-app-01] and downloads GitHub Releases assets before copying files', () => {
		const deployment = readFileSync('docs/DEPLOYMENT.md', 'utf-8');

		expect(deployment).toContain('[LAPTOP DEV]');
		expect(deployment).toContain('[SERVER pg-app-01]');
		expect(deployment).toContain('curl -fsSLO');
		expect(deployment).toContain('/tmp/nusalaju-release');
		expect(deployment).toContain('sudo cp /tmp/nusalaju-release/env.patroni-ha.example /etc/nusalaju/app.env');
		expect(deployment).toContain('sudo cp /tmp/nusalaju-release/nusalaju.container /etc/containers/systemd/nusalaju.container');
		expect(deployment).not.toContain('sudo cp deploy/podman/');

		const downloadIdx = deployment.indexOf('curl -fsSLO');
		const copyEnvIdx = deployment.indexOf('sudo cp /tmp/nusalaju-release/env.patroni-ha.example');
		const copyQuadletIdx = deployment.indexOf('sudo cp /tmp/nusalaju-release/nusalaju.container');
		const pullIdx = deployment.indexOf('sudo podman pull');
		const startIdx = deployment.indexOf('sudo systemctl start nusalaju');

		expect(downloadIdx).toBeGreaterThan(-1);
		expect(copyEnvIdx).toBeGreaterThan(downloadIdx);
		expect(copyQuadletIdx).toBeGreaterThan(copyEnvIdx);
		expect(pullIdx).toBeGreaterThan(copyQuadletIdx);
		expect(startIdx).toBeGreaterThan(pullIdx);

		expect(deployment).toContain('systemctl cat nusalaju');
		expect(deployment).toContain('/usr/local/sbin/nusalaju-update');
		expect(deployment).toContain('AutoUpdate=registry');
	});

	it('documents real AlmaLinux 9 Podman Quadlet & GHCR troubleshooting scenarios', () => {
		const troubleshooting = readFileSync('docs/TROUBLESHOOTING.md', 'utf-8');

		expect(troubleshooting).toContain("cp: cannot stat 'deploy/podman/...'");
		expect(troubleshooting).toContain('Unit nusalaju.service not found');
		expect(troubleshooting).toContain('/usr/libexec/podman/quadlet --dryrun');
		expect(troubleshooting).toContain('unauthorized');
		expect(troubleshooting).toContain('systemctl enable nusalaju');
		expect(troubleshooting).toContain('TimeoutStartSec');
	});

	it('bumps version consistently to 1.0.23 and extracts v1.0.23 notes from CHANGELOG.md', () => {
		const pkg = JSON.parse(readFileSync('package.json', 'utf-8')) as { name: string; version: string };
		expect(pkg.name).toBe('nusalaju');
		expect(pkg.version).toBe('1.0.23');

		const changelog = readFileSync('CHANGELOG.md', 'utf-8');
		const notes = extractVersionNotes(changelog, 'v1.0.23');
		expect(notes).not.toBeNull();
		expect(notes).toContain('## [1.0.23]');
		expect(notes).toContain('RUN_MIGRATIONS_ON_START');
		const wf = readFileSync('.github/workflows/build-podman-release.yml', 'utf-8');
		expect(wf).toContain('release-assets/env.patroni-ha.example');
		expect(wf).not.toContain('release-assets/.env.patroni-ha.example');
	});
});

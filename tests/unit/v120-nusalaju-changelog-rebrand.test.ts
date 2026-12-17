// Copyright (C) 2026 Nusalaju Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { extractVersionNotes } from '../../scripts/extract-changelog.mjs';

describe('v1.0.20 Nusalaju Identity Unification & Automated Changelog Releases', () => {
	it('separates CHANGELOG.md cleanly from README.md and extracts release notes accurately', () => {
		expect(existsSync('CHANGELOG.md')).toBe(true);
		const changelog = readFileSync('CHANGELOG.md', 'utf-8');
		const readme = readFileSync('README.md', 'utf-8');

		expect(readme).toContain('CHANGELOG.md');
		expect(readme).not.toContain('## Changelog');

		const v120Notes = extractVersionNotes(changelog, 'v1.0.20');
		expect(v120Notes).not.toBeNull();
		expect(v120Notes).toContain('## [1.0.20]');
		expect(v120Notes).toContain('nusalaju');

		const v119Notes = extractVersionNotes(changelog, '1.0.19');
		expect(v119Notes).not.toBeNull();
		expect(v119Notes).toContain('## [1.0.19]');

		expect(extractVersionNotes(changelog, '9.9.9')).toBeNull();
		expect(extractVersionNotes(changelog, '')).toBeNull();
	});

	it('unifies package, Podman Quadlet, Containerfile, compose, and release workflow under nusalaju', () => {
		const pkg = JSON.parse(readFileSync('package.json', 'utf-8')) as { name: string; version: string };
		expect(pkg.name).toBe('nusalaju');
		expect(pkg.version).toBe('1.0.24');

		expect(existsSync('deploy/podman/nusalaju.container')).toBe(true);
		expect(existsSync('deploy/podman/transport-reservation.container')).toBe(false);

		const quadlet = readFileSync('deploy/podman/nusalaju.container', 'utf-8');
		expect(quadlet).toContain('ContainerName=nusalaju');
		expect(quadlet).toContain('EnvironmentFile=/etc/nusalaju/app.env');
		expect(quadlet).toContain('Volume=/var/lib/nusalaju/data:/app/data:Z');
		expect(quadlet).not.toContain('transport-reservation');

		const containerfile = readFileSync('deploy/podman/Containerfile', 'utf-8');
		expect(containerfile).toContain('ARG APP_VERSION=v1.0.24');
		expect(containerfile).toContain('org.opencontainers.image.title="Nusalaju"');

		const compose = readFileSync('compose.yml', 'utf-8');
		expect(compose).toContain('nusalaju_dev');
		expect(compose).not.toContain('transport_reservation');

		const workflow = readFileSync('.github/workflows/build-podman-release.yml', 'utf-8');
		expect(workflow).toContain('nusalaju-${VERSION}.oci.tar.gz');
		expect(workflow).toContain('nusalaju.container');
		expect(workflow).toContain('scripts/extract-changelog.mjs');
		expect(workflow).toContain('--notes-file');
		expect(workflow).toContain('Nusalaju ${VERSION}');
		expect(workflow).not.toContain('transport-reservation');
	});

	it('updates update-from-release.sh, update-check User-Agent, and active docs to /etc/nusalaju paths', () => {
		const updateScript = readFileSync('deploy/podman/update-from-release.sh', 'utf-8');
		expect(updateScript).toContain('SERVICE_NAME="nusalaju"');
		expect(updateScript).toContain('ENV_FILE="/etc/nusalaju/app.env"');

		const updateCheck = readFileSync('src/lib/server/services/update-check.service.ts', 'utf-8');
		expect(updateCheck).toContain('nusalaju/${env.APP_VERSION}');

		const deploymentDoc = readFileSync('docs/DEPLOYMENT.md', 'utf-8');
		expect(deploymentDoc).toContain('/etc/nusalaju/app.env');
		expect(deploymentDoc).toContain('/var/lib/nusalaju/data');
		expect(deploymentDoc).toContain('nusalaju.container');
		expect(deploymentDoc).not.toContain('/etc/transport-reservation');
		expect(deploymentDoc).not.toContain('/var/lib/transport-reservation');

		const envPatroni = readFileSync('deploy/podman/.env.patroni-ha.example', 'utf-8');
		expect(envPatroni).not.toContain('/etc/transport-reservation');
		const envUniversal = readFileSync('deploy/podman/.env.universal.example', 'utf-8');
		expect(envUniversal).not.toContain('/etc/transport-reservation');
	});
});

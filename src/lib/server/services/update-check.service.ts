// Copyright (C) 2026 Transport Reservation Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { isNewerVersion } from '#lib/domain/semver.ts';
import { getEnv } from '../config/env.ts';
import { logger } from '../logger.ts';

export interface UpdateCheckStatus {
	enabled: boolean;
	currentVersion: string;
	latestVersion: string | null;
	updateAvailable: boolean;
	status: 'disabled' | 'dev' | 'up-to-date' | 'update-available' | 'unknown';
	checkedAt: string | null;
}

const CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours
let cached: { value: UpdateCheckStatus; expiresAt: number } | null = null;

export async function checkLatestRelease(): Promise<UpdateCheckStatus> {
	const env = getEnv();
	if (!env.UPDATE_CHECK_ENABLED || !env.GITHUB_REPO) {
		return {
			enabled: false,
			currentVersion: env.APP_VERSION,
			latestVersion: null,
			updateAvailable: false,
			status: 'disabled',
			checkedAt: null
		};
	}

	if (env.APP_VERSION === 'dev') {
		return {
			enabled: true,
			currentVersion: env.APP_VERSION,
			latestVersion: null,
			updateAvailable: false,
			status: 'dev',
			checkedAt: new Date().toISOString()
		};
	}

	if (cached && cached.expiresAt > Date.now()) {
		return cached.value;
	}

	const controller = new AbortController();
	const timeout = setTimeout(() => controller.abort(), 5000);
	const checkedAt = new Date().toISOString();

	try {
		const res = await fetch(`https://api.github.com/repos/${env.GITHUB_REPO}/releases/latest`, {
			signal: controller.signal,
			headers: {
				Accept: 'application/vnd.github+json',
				'User-Agent': `transport-reservation/${env.APP_VERSION}`
			}
		});
		if (!res.ok) {
			throw new Error(`GitHub API HTTP ${res.status}`);
		}
		const data = (await res.json()) as { tag_name?: string };
		const latest = typeof data.tag_name === 'string' ? data.tag_name : null;
		const updateAvailable = latest ? isNewerVersion(env.APP_VERSION, latest) : false;

		const result: UpdateCheckStatus = {
			enabled: true,
			currentVersion: env.APP_VERSION,
			latestVersion: latest,
			updateAvailable,
			status: latest ? (updateAvailable ? 'update-available' : 'up-to-date') : 'unknown',
			checkedAt
		};
		cached = { value: result, expiresAt: Date.now() + CACHE_TTL_MS };
		return result;
	} catch (err) {
		logger.warn('Read-only GitHub release check failed (non-fatal)', { error: err });
		const fallback: UpdateCheckStatus = {
			enabled: true,
			currentVersion: env.APP_VERSION,
			latestVersion: null,
			updateAvailable: false,
			status: 'unknown',
			checkedAt
		};
		cached = { value: fallback, expiresAt: Date.now() + CACHE_TTL_MS };
		return fallback;
	} finally {
		clearTimeout(timeout);
	}
}

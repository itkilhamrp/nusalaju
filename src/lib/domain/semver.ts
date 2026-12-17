// Copyright (C) 2026 Transport Reservation Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

const SEMVER_RE = /^v?(\d+)\.(\d+)\.(\d+)$/;

export interface ParsedSemver {
	major: number;
	minor: number;
	patch: number;
}

export function parseSemver(input: string): ParsedSemver | null {
	const match = SEMVER_RE.exec(input.trim());
	if (!match) return null;
	return {
		major: Number(match[1]),
		minor: Number(match[2]),
		patch: Number(match[3])
	};
}

/**
 * Returns -1 if a < b, 0 if a == b, 1 if a > b. Returns null if either is invalid.
 */
export function compareSemver(a: string, b: string): -1 | 0 | 1 | null {
	const pa = parseSemver(a);
	const pb = parseSemver(b);
	if (!pa || !pb) return null;

	if (pa.major !== pb.major) return pa.major < pb.major ? -1 : 1;
	if (pa.minor !== pb.minor) return pa.minor < pb.minor ? -1 : 1;
	if (pa.patch !== pb.patch) return pa.patch < pb.patch ? -1 : 1;
	return 0;
}

export function isNewerVersion(current: string, latest: string): boolean {
	const cmp = compareSemver(current, latest);
	return cmp !== null && cmp < 0;
}

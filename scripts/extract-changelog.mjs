// Copyright (C) 2026 Nusalaju Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import fs from 'node:fs';
import path from 'node:path';

/**
 * Extracts a specific version section from a Keep a Changelog formatted CHANGELOG.md.
 * Usage: node scripts/extract-changelog.mjs <version> [--changelog CHANGELOG.md] [--out RELEASE_NOTES.md]
 */
function parseArgs(argv) {
	let version = '';
	let changelogPath = 'CHANGELOG.md';
	let outPath = '';

	for (let i = 0; i < argv.length; i += 1) {
		const arg = argv[i];
		if (arg === '--changelog' && argv[i + 1]) {
			changelogPath = argv[i + 1];
			i += 1;
		} else if (arg === '--out' && argv[i + 1]) {
			outPath = argv[i + 1];
			i += 1;
		} else if (!arg.startsWith('-') && !version) {
			version = arg;
		}
	}

	return { version, changelogPath, outPath };
}

export function extractVersionNotes(markdown, rawVersion) {
	const normalized = String(rawVersion || '')
		.trim()
		.replace(/^v/i, '');
	if (!normalized) {
		return null;
	}

	const escaped = normalized.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
	const lines = markdown.split(/\r?\n/);
	const headingPattern = new RegExp(`^##\\s+\\[?v?${escaped}\\]?(?:\\s+-\\s+.*|\\s*)$`, 'i');
	const nextHeadingPattern = /^##\s+/;

	let startIdx = -1;
	for (let i = 0; i < lines.length; i += 1) {
		if (headingPattern.test(lines[i].trim())) {
			startIdx = i;
			break;
		}
	}

	if (startIdx === -1) {
		return null;
	}

	let endIdx = lines.length;
	for (let i = startIdx + 1; i < lines.length; i += 1) {
		if (nextHeadingPattern.test(lines[i].trim())) {
			endIdx = i;
			break;
		}
	}

	const body = lines
		.slice(startIdx + 1, endIdx)
		.join('\n')
		.trim();
	if (!body) {
		return null;
	}

	return `${lines[startIdx].trim()}\n\n${body}\n`;
}

const isDirectRun =
	process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname);

if (isDirectRun) {
	const { version, changelogPath, outPath } = parseArgs(process.argv.slice(2));
	if (!version) {
		console.error('Usage: node scripts/extract-changelog.mjs <version> [--changelog CHANGELOG.md] [--out FILE]');
		process.exit(1);
	}
	if (!fs.existsSync(changelogPath)) {
		console.error(`Changelog file not found: ${changelogPath}`);
		process.exit(1);
	}
	const markdown = fs.readFileSync(changelogPath, 'utf8');
	const extracted = extractVersionNotes(markdown, version);
	if (!extracted) {
		console.error(`No changelog section found for version "${version}" in ${changelogPath}`);
		process.exit(1);
	}
	if (outPath) {
		fs.mkdirSync(path.dirname(path.resolve(outPath)), { recursive: true });
		fs.writeFileSync(outPath, extracted, 'utf8');
		console.log(`Extracted release notes for ${version} -> ${outPath}`);
	} else {
		process.stdout.write(extracted);
	}
}

// Copyright (C) 2026 Transport Reservation Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const idPath = path.join(ROOT, 'src/lib/i18n/id.json');
const enPath = path.join(ROOT, 'src/lib/i18n/en.json');

const idDict = JSON.parse(fs.readFileSync(idPath, 'utf8')) as Record<string, string>;
const enDict = JSON.parse(fs.readFileSync(enPath, 'utf8')) as Record<string, string>;

const idKeys = new Set(Object.keys(idDict));
const enKeys = new Set(Object.keys(enDict));

let hasError = false;

for (const key of idKeys) {
	if (!enKeys.has(key)) {
		console.error(`Missing key in en.json: ${key}`);
		hasError = true;
	}
}
for (const key of enKeys) {
	if (!idKeys.has(key)) {
		console.error(`Missing key in id.json: ${key}`);
		hasError = true;
	}
}

const parameterizedKeys = new Set<string>();
for (const [key, value] of Object.entries(idDict)) {
	if (/\{[a-zA-Z0-9_]+\}/.test(value)) {
		parameterizedKeys.add(key);
	}
}

function walkSrc(dir: string, acc: string[] = []): string[] {
	for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
		const full = path.join(dir, entry.name);
		if (entry.isDirectory()) {
			walkSrc(full, acc);
		} else if (entry.name.endsWith('.ts') || entry.name.endsWith('.svelte')) {
			acc.push(full);
		}
	}
	return acc;
}

const files = walkSrc(path.join(ROOT, 'src'));
const literalRe = /\bt\(\s*[^,]+,\s*['"]([a-zA-Z0-9_.-]+)['"]\s*([,)])/g;

for (const file of files) {
	const content = fs.readFileSync(file, 'utf8');
	let match: RegExpExecArray | null;
	while ((match = literalRe.exec(content)) !== null) {
		const key = match[1];
		const nextToken = match[2];
		if (!idKeys.has(key) || !enKeys.has(key)) {
			console.error(`Missing i18n key "${key}" used in ${path.relative(ROOT, file)}`);
			hasError = true;
		} else if (parameterizedKeys.has(key) && nextToken !== ',') {
			console.error(
				`Missing interpolation params for parameterized i18n key "${key}" in ${path.relative(ROOT, file)}`
			);
			hasError = true;
		}
	}
}

if (hasError) {
	process.exit(1);
}

console.log(
	`i18n:check passed (${idKeys.size} keys, 100% parity between id.json and en.json, all parameterized keys verified).`
);

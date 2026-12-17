// Copyright (C) 2026 Nusalaju Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const HEADER_FILE = path.join(ROOT, 'scripts', 'license-header.txt');
const HEADER_LINES = fs
	.readFileSync(HEADER_FILE, 'utf8')
	.trim()
	.split(/\r?\n/)
	.map((l) => l.trim());

// Immutable historical SQL migrations preserve their original SHA-256 checksums
const LEGACY_MIGRATION_COPYRIGHT = 'Copyright (C) 2026 Transport Reservation Contributors';

const IGNORE_DIRS = new Set([
	'.git',
	'pnpm-lock.yaml',
	'.svelte-kit',
	'node_modules',
	'build',
	'dist',
	'tools',
	'data',
	'coverage',
	'release-assets'
]);

const COMMENT_STYLE: Record<string, { prefix: string; suffix?: string }> = {
	'.ts': { prefix: '// ' },
	'.js': { prefix: '// ' },
	'.mjs': { prefix: '// ' },
	'.css': { prefix: '/* ', suffix: ' */' },
	'.html': { prefix: '<!-- ', suffix: ' -->' },
	'.svelte': { prefix: '<!-- ', suffix: ' -->' },
	'.sql': { prefix: '-- ' },
	'.sh': { prefix: '# ' },
	'.yml': { prefix: '# ' },
	'.yaml': { prefix: '# ' }
};

function hasAddlicenseBinary(): boolean {
	try {
		execFileSync('addlicense', ['-h'], { stdio: 'ignore' });
		return true;
	} catch {
		return false;
	}
}

function walk(dir: string, acc: string[] = []): string[] {
	for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
		if (IGNORE_DIRS.has(entry.name)) continue;
		const full = path.join(dir, entry.name);
		if (entry.isDirectory()) {
			walk(full, acc);
		} else {
			const ext = path.extname(entry.name).toLowerCase();
			if (ext in COMMENT_STYLE) {
				acc.push(full);
			}
		}
	}
	return acc;
}

function formatHeader(ext: string): string {
	const style = COMMENT_STYLE[ext];
	if (style.suffix) {
		return HEADER_LINES.map((l) => `${style.prefix}${l}${style.suffix}`).join('\n') + '\n\n';
	}
	return HEADER_LINES.map((l) => `${style.prefix}${l}`).join('\n') + '\n\n';
}

function hasValidHeader(content: string, relPath: string): boolean {
	const head = content.slice(0, 600);
	if (HEADER_LINES.every((line) => head.includes(line))) {
		return true;
	}
	if (relPath.startsWith(`migrations${path.sep}`) || relPath.startsWith('migrations/')) {
		return head.includes(LEGACY_MIGRATION_COPYRIGHT) && head.includes('SPDX-License-Identifier: AGPL-3.0-or-later');
	}
	return false;
}

function main(): void {
	const mode = process.argv.includes('--check') ? 'check' : 'add';

	if (hasAddlicenseBinary()) {
		const args = [
			'-f',
			HEADER_FILE,
			'-ignore',
			'node_modules/**',
			'-ignore',
			'.svelte-kit/**',
			'-ignore',
			'build/**',
			'-ignore',
			'tools/**',
			'-ignore',
			'data/**',
			'-ignore',
			'coverage/**',
			'-ignore',
			'release-assets/**',
			'-ignore',
			'migrations/**',
			'-ignore',
			'**/*.json',
			'-ignore',
			'**/*.md',
			'-ignore',
			'**/pnpm-lock.yaml'
		];
		if (mode === 'check') args.unshift('-check');
		args.push('.');
		execFileSync('addlicense', args, { stdio: 'inherit' });
		console.log(`addlicense (${mode}) passed.`);
		return;
	}

	const files = walk(ROOT);
	const missing: string[] = [];

	for (const file of files) {
		const relPath = path.relative(ROOT, file);
		const content = fs.readFileSync(file, 'utf8');
		if (hasValidHeader(content, relPath)) continue;

		if (mode === 'check') {
			missing.push(relPath);
			continue;
		}

		const ext = path.extname(file).toLowerCase();
		const header = formatHeader(ext);
		if (content.startsWith('#!') || (ext === '.html' && /^<!doctype\s+html>/i.test(content))) {
			const nl = content.indexOf('\n');
			const firstLine = nl >= 0 ? content.slice(0, nl + 1) : `${content}\n`;
			const rest = nl >= 0 ? content.slice(nl + 1).replace(/^\n*/, '') : '';
			fs.writeFileSync(file, `${firstLine}${header}${rest}`, 'utf8');
		} else {
			fs.writeFileSync(file, `${header}${content}`, 'utf8');
		}
		console.log(`Added header: ${relPath}`);
	}

	if (mode === 'check' && missing.length > 0) {
		console.error('Missing GNU AGPL-3.0-or-later license headers in:');
		for (const m of missing) console.error(`  - ${m}`);
		process.exit(1);
	}

	console.log(
		`License header ${mode} passed across ${files.length} files (SPDX: AGPL-3.0-or-later, addlicense-compatible).`
	);
}

main();

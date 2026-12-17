// Copyright (C) 2026 Transport Reservation Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import readline from 'node:readline';
import postgres from 'postgres';
import { getEnv } from '../src/lib/server/config/env.ts';
import { hashPassword } from '../src/lib/server/auth/password.ts';
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from '../src/lib/server/auth/constants.ts';

function askQuestion(rl: readline.Interface, prompt: string): Promise<string> {
	return new Promise((resolve) => rl.question(prompt, (ans) => resolve(ans.trim())));
}

function askPasswordHidden(prompt: string): Promise<string> {
	return new Promise((resolve, reject) => {
		const stdin = process.stdin;
		const stdout = process.stdout;
		stdout.write(prompt);
		if (!stdin.isTTY) {
			const rl = readline.createInterface({ input: stdin });
			rl.once('line', (line) => {
				rl.close();
				resolve(line.trim());
			});
			return;
		}
		stdin.setRawMode(true);
		stdin.resume();
		stdin.setEncoding('utf8');
		let pwd = '';
		const onData = (char: string) => {
			if (char === '\r' || char === '\n') {
				stdin.setRawMode(false);
				stdin.pause();
				stdin.removeListener('data', onData);
				stdout.write('\n');
				resolve(pwd);
			} else if (char === '\u0003') {
				stdin.setRawMode(false);
				stdin.pause();
				stdin.removeListener('data', onData);
				stdout.write('\n');
				reject(new Error('Aborted by user'));
			} else if (char === '\u007f' || char === '\b') {
				pwd = pwd.slice(0, -1);
			} else {
				pwd += char;
			}
		};
		stdin.on('data', onData);
	});
}

async function main(): Promise<void> {
	const env = getEnv();
	if (!env.DATABASE_URL) {
		throw new Error('DATABASE_URL is required to create an admin account.');
	}

	const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
	const email = (await askQuestion(rl, 'Admin email: ')).toLowerCase();
	const fullName = await askQuestion(rl, 'Admin full name: ');
	const rawPhone = await askQuestion(rl, 'Admin phone (e.g. +6281234567890): ');
	rl.close();

	const phone = rawPhone.replace(/[\s-]+/g, '');
	if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
		throw new Error('Invalid email format.');
	}
	if (fullName.length < 2 || fullName.length > 100) {
		throw new Error('Full name must be 2-100 characters.');
	}
	if (!/^\+?[0-9]{8,15}$/.test(phone)) {
		throw new Error('Phone must match ^\\+?[0-9]{8,15}$.');
	}

	const password = await askPasswordHidden('Admin password (min 8 chars): ');
	const confirm = await askPasswordHidden('Confirm password: ');

	if (password !== confirm) {
		throw new Error('Passwords do not match.');
	}
	if (password.length < PASSWORD_MIN_LENGTH || password.length > PASSWORD_MAX_LENGTH) {
		throw new Error(`Password must be ${PASSWORD_MIN_LENGTH}-${PASSWORD_MAX_LENGTH} characters.`);
	}

	const passwordHash = await hashPassword(password);

	const sql = postgres(env.DATABASE_URL, {
		prepare: false,
		max: 1,
		connect_timeout: env.DB_CONNECT_TIMEOUT
	});

	try {
		const [user] = await sql<Array<{ id: string; email: string; role: string }>>`
			INSERT INTO users (email, full_name, phone, password_hash, role, is_active, must_change_password)
			VALUES (${email}, ${fullName}, ${phone}, ${passwordHash}, 'admin', true, false)
			ON CONFLICT (lower(email)) DO NOTHING
			RETURNING id::text AS id, email, role
		`;
		if (!user) {
			throw new Error(`A user with email "${email}" already exists.`);
		}
		console.log(`Admin account created successfully: ${user.email} (${user.role})`);
	} finally {
		await sql.end({ timeout: 5 });
	}
}

main()
	.then(() => process.exit(0))
	.catch((err) => {
		console.error('Failed to create admin:', err instanceof Error ? err.message : String(err));
		process.exit(1);
	});

// Copyright (C) 2026 Transport Reservation Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import {
	SCRYPT_KEYLEN,
	SCRYPT_MAXMEM,
	SCRYPT_N,
	SCRYPT_P,
	SCRYPT_R,
	SCRYPT_SALT_BYTES
} from './constants.ts';

function scryptAsync(
	password: string,
	salt: Buffer,
	keylen: number,
	options: { N: number; r: number; p: number; maxmem: number }
): Promise<Buffer> {
	return new Promise((resolve, reject) => {
		scrypt(password, salt, keylen, options, (err, derivedKey) => {
			if (err) reject(err);
			else resolve(derivedKey);
		});
	});
}

export async function hashPassword(password: string): Promise<string> {
	const salt = randomBytes(SCRYPT_SALT_BYTES);
	const derived = await scryptAsync(password, salt, SCRYPT_KEYLEN, {
		N: SCRYPT_N,
		r: SCRYPT_R,
		p: SCRYPT_P,
		maxmem: SCRYPT_MAXMEM
	});
	return `scrypt$N=${SCRYPT_N},r=${SCRYPT_R},p=${SCRYPT_P}$${salt.toString('hex')}$${derived.toString('hex')}`;
}

export async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
	const parts = storedHash.split('$');
	if (parts.length !== 4 || parts[0] !== 'scrypt') {
		return false;
	}
	const paramMap = new Map<string, number>();
	for (const kv of parts[1].split(',')) {
		const [k, v] = kv.split('=');
		if (k && v) paramMap.set(k, Number(v));
	}
	const N = paramMap.get('N');
	const r = paramMap.get('r');
	const p = paramMap.get('p');
	if (!N || !r || !p) return false;

	const salt = Buffer.from(parts[2], 'hex');
	const expected = Buffer.from(parts[3], 'hex');
	if (salt.length === 0 || expected.length === 0) return false;

	const derived = await scryptAsync(password, salt, expected.length, {
		N,
		r,
		p,
		maxmem: Math.max(SCRYPT_MAXMEM, 256 * N * r)
	});
	if (derived.length !== expected.length) return false;
	return timingSafeEqual(derived, expected);
}

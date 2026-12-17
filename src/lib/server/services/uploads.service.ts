// Copyright (C) 2026 Transport Reservation Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { getEnv } from '../config/env.ts';
import { AppError } from '../errors.ts';

export const MAX_PROOF_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB raw upload limit
export const MAX_PROOF_DIMENSION = 1600;
export const WEBP_QUALITY = 82;
export const MAX_INPUT_PIXELS = 40_000_000; // 40 MP decompression-bomb guard

export interface DetectedImageType {
	mime: 'image/jpeg' | 'image/png' | 'image/webp';
	ext: 'jpg' | 'png' | 'webp';
}

export function detectImageMagicBytes(buf: Uint8Array): DetectedImageType | null {
	if (buf.length < 12) return null;

	// JPEG: FF D8 FF
	if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
		return { mime: 'image/jpeg', ext: 'jpg' };
	}

	// PNG: 89 50 4E 47 0D 0A 1A 0A
	if (
		buf[0] === 0x89 &&
		buf[1] === 0x50 &&
		buf[2] === 0x4e &&
		buf[3] === 0x47 &&
		buf[4] === 0x0d &&
		buf[5] === 0x0a &&
		buf[6] === 0x1a &&
		buf[7] === 0x0a
	) {
		return { mime: 'image/png', ext: 'png' };
	}

	// WebP: RIFF....WEBP
	if (
		buf[0] === 0x52 &&
		buf[1] === 0x49 &&
		buf[2] === 0x46 &&
		buf[3] === 0x46 &&
		buf[8] === 0x57 &&
		buf[9] === 0x45 &&
		buf[10] === 0x42 &&
		buf[11] === 0x50
	) {
		return { mime: 'image/webp', ext: 'webp' };
	}

	return null;
}

/**
 * Validates raw image bytes via magic numbers, then decodes, auto-orients (EXIF),
 * strips all metadata, caps the longest edge to 1600px without enlarging, and
 * encodes to crisp, lightweight WebP.
 */
export async function convertProofImageToWebp(bytes: Uint8Array): Promise<Uint8Array> {
	if (bytes.byteLength === 0 || bytes.byteLength > MAX_PROOF_SIZE_BYTES) {
		throw new AppError('PAYMENT_PROOF_INVALID', 400);
	}
	const detected = detectImageMagicBytes(bytes);
	if (!detected) {
		throw new AppError('PAYMENT_PROOF_INVALID', 400);
	}

	try {
		const webpBuffer = await sharp(bytes, {
			limitInputPixels: MAX_INPUT_PIXELS,
			failOn: 'error'
		})
			.rotate()
			.resize({
				width: MAX_PROOF_DIMENSION,
				height: MAX_PROOF_DIMENSION,
				fit: 'inside',
				withoutEnlargement: true
			})
			.webp({
				quality: WEBP_QUALITY,
				effort: 4,
				smartSubsample: true
			})
			.toBuffer();

		const output = new Uint8Array(webpBuffer);
		const verified = detectImageMagicBytes(output);
		if (!verified || verified.mime !== 'image/webp') {
			throw new AppError('PAYMENT_PROOF_INVALID', 400);
		}
		return output;
	} catch (err) {
		if (err instanceof AppError) throw err;
		throw new AppError('PAYMENT_PROOF_INVALID', 400);
	}
}

export function getProofsDir(): string {
	const env = getEnv();
	return path.resolve(env.DATA_DIR, 'payment-proofs');
}

export async function savePaymentProofFile(file: File): Promise<string> {
	if (!file || file.size <= 0 || file.size > MAX_PROOF_SIZE_BYTES) {
		throw new AppError('PAYMENT_PROOF_INVALID', 400);
	}
	const arrayBuffer = await file.arrayBuffer();
	const rawBytes = new Uint8Array(arrayBuffer);
	const webpBytes = await convertProofImageToWebp(rawBytes);

	const dir = getProofsDir();
	await fs.mkdir(dir, { recursive: true });
	const fileName = `${randomUUID()}.webp`;
	await fs.writeFile(path.join(dir, fileName), webpBytes);
	return fileName;
}

export async function readPaymentProofFile(
	fileName: string
): Promise<{ bytes: Uint8Array; mime: DetectedImageType['mime'] }> {
	if (!/^[0-9a-f-]{36}\.(webp|jpg|png)$/i.test(fileName)) {
		throw new AppError('NOT_FOUND', 404);
	}
	const fullPath = path.join(getProofsDir(), fileName);
	let data: Buffer;
	try {
		data = await fs.readFile(fullPath);
	} catch {
		throw new AppError('NOT_FOUND', 404);
	}
	const bytes = new Uint8Array(data);
	const detected = detectImageMagicBytes(bytes);
	if (!detected) {
		throw new AppError('NOT_FOUND', 404);
	}
	return { bytes, mime: detected.mime };
}

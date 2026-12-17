// Copyright (C) 2026 Transport Reservation Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { resetEnvCache } from '../../src/lib/server/config/env.ts';
import {
	MAX_PROOF_DIMENSION,
	MAX_PROOF_SIZE_BYTES,
	convertProofImageToWebp,
	detectImageMagicBytes,
	readPaymentProofFile,
	savePaymentProofFile
} from '../../src/lib/server/services/uploads.service.ts';

describe('uploads.service WebP conversion', () => {
	let tempDir: string;
	const prevDataDir = process.env.DATA_DIR;

	beforeAll(async () => {
		tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'tr-uploads-test-'));
		process.env.DATA_DIR = tempDir;
		resetEnvCache();
	});

	afterAll(async () => {
		if (prevDataDir === undefined) {
			delete process.env.DATA_DIR;
		} else {
			process.env.DATA_DIR = prevDataDir;
		}
		resetEnvCache();
		await fs.rm(tempDir, { recursive: true, force: true });
	});

	it('converts PNG to valid WebP and saves with .webp extension', async () => {
		const pngBuf = await sharp({
			create: { width: 400, height: 300, channels: 4, background: { r: 0, g: 122, b: 255, alpha: 1 } }
		})
			.png()
			.toBuffer();

		const file = new File([new Uint8Array(pngBuf)], 'receipt.png', { type: 'image/png' });
		const savedName = await savePaymentProofFile(file);
		expect(savedName).toMatch(/^[0-9a-f-]{36}\.webp$/);

		const readBack = await readPaymentProofFile(savedName);
		expect(readBack.mime).toBe('image/webp');
		expect(detectImageMagicBytes(readBack.bytes)?.mime).toBe('image/webp');
		const meta = await sharp(readBack.bytes).metadata();
		expect(meta.format).toBe('webp');
		expect(meta.width).toBe(400);
		expect(meta.height).toBe(300);
	});

	it('converts oversized JPEG to WebP, caps dimensions at 1600px, and strips EXIF', async () => {
		const jpgBuf = await sharp({
			create: { width: 2400, height: 1800, channels: 3, background: { r: 245, g: 245, b: 245 } }
		})
			.withMetadata({ exif: { IFD0: { Make: 'TestCamera' } } })
			.jpeg({ quality: 92 })
			.toBuffer();

		const webpBytes = await convertProofImageToWebp(new Uint8Array(jpgBuf));
		expect(detectImageMagicBytes(webpBytes)?.mime).toBe('image/webp');

		const meta = await sharp(webpBytes).metadata();
		expect(meta.format).toBe('webp');
		expect(meta.width).toBeLessThanOrEqual(MAX_PROOF_DIMENSION);
		expect(meta.height).toBeLessThanOrEqual(MAX_PROOF_DIMENSION);
		expect(meta.exif).toBeUndefined();
	});

	it('rejects non-image payloads (SVG/HTML/text) and oversized buffers', async () => {
		const svgBytes = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"></svg>');
		await expect(convertProofImageToWebp(svgBytes)).rejects.toThrow();

		const tooLarge = new Uint8Array(MAX_PROOF_SIZE_BYTES + 1);
		tooLarge[0] = 0xff;
		tooLarge[1] = 0xd8;
		tooLarge[2] = 0xff;
		await expect(convertProofImageToWebp(tooLarge)).rejects.toThrow();
	});
});

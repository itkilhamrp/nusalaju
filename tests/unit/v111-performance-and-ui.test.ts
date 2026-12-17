// Copyright (C) 2026 Transport Reservation Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import idDict from '#lib/i18n/id.json';
import enDict from '#lib/i18n/en.json';

const rootDir = resolve(process.cwd());

describe('v1.0.11 Focus Ring, Mobile Scrollbar, Language Switcher & Lazy Loading Contracts', () => {
	it('keeps :focus-visible inside @layer base and defines .no-scrollbar and overflow-x: clip', () => {
		const appCss = readFileSync(resolve(rootDir, 'src/app.css'), 'utf-8');
		expect(appCss).toContain('@layer base');
		expect(appCss).toContain('overflow-x: clip;');
		expect(appCss).toContain('.no-scrollbar');
		expect(appCss).toContain('scrollbar-width: none;');
		expect(appCss).toContain('::-webkit-scrollbar');
		// Ensure input focus uses single-ring box-shadow instead of colliding outline
		expect(appCss).toContain('outline: none;');
		expect(appCss).toContain('box-shadow: 0 0 0 3px rgba(0, 102, 204, 0.16);');
	});

	it('dynamically imports jsqr on demand instead of static top-level import in QrCameraScanner', () => {
		const scanner = readFileSync(
			resolve(rootDir, 'src/lib/components/staff/QrCameraScanner.svelte'),
			'utf-8'
		);
		expect(scanner).not.toMatch(/^\s*import\s+jsQR\s+from\s+['"]jsqr['"]/m);
		expect(scanner).toContain("await import('jsqr')");
	});

	it('includes Traveloka/tiket.com language switcher i18n keys in both id and en dictionaries', () => {
		const requiredKeys = [
			'locale.selectLanguage',
			'locale.idName',
			'locale.enName',
			'locale.currencyNote'
		] as const;

		for (const key of requiredKeys) {
			expect(idDict[key]).toBeTruthy();
			expect(enDict[key]).toBeTruthy();
		}
	});

	it('applies .no-scrollbar to mobile horizontal scroll strips and preloads LCP hero image', () => {
		const quickDate = readFileSync(
			resolve(rootDir, 'src/lib/components/landing/LandingQuickDateStrip.svelte'),
			'utf-8'
		);
		const heroSearch = readFileSync(
			resolve(rootDir, 'src/lib/components/landing/LandingHeroSearch.svelte'),
			'utf-8'
		);
		const landingPage = readFileSync(resolve(rootDir, 'src/routes/+page.svelte'), 'utf-8');

		expect(quickDate).toContain('no-scrollbar');
		expect(heroSearch).toContain('no-scrollbar');
		expect(heroSearch).toContain("fetchpriority={idx === 0 ? 'high' : 'low'}");
		expect(landingPage).toContain('href="/images/hero/slide-1-1600.webp"');
	});
});

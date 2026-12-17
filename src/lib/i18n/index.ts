// Copyright (C) 2026 Transport Reservation Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import idDict from './id.json' with { type: 'json' };
import enDict from './en.json' with { type: 'json' };
import type { Locale } from '#lib/domain/types.ts';

export type TranslationKey = keyof typeof idDict;

const DICTS: Record<Locale, Record<string, string>> = {
	id: idDict,
	en: enDict
};

export function normalizeLocale(value: string | null | undefined, fallback: Locale = 'id'): Locale {
	if (value === 'id' || value === 'en') return value;
	return fallback;
}

export function t(
	locale: Locale,
	key: TranslationKey | string,
	params?: Record<string, string | number>
): string {
	const dict = DICTS[locale] ?? DICTS.id;
	let template = dict[key] ?? DICTS.id[key] ?? key;
	if (params) {
		for (const [k, v] of Object.entries(params)) {
			template = template.replaceAll(`{${k}}`, String(v));
		}
	}
	return template;
}

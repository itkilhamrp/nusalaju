// Copyright (C) 2026 Transport Reservation Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { RequestHandler } from './$types';
import { LOCALE_COOKIE_NAME } from '#lib/server/auth/constants.ts';
import { isSecureCookie } from '#lib/server/auth/session.ts';

export const POST: RequestHandler = async ({ request, cookies }) => {
	let locale = 'id';
	const ct = request.headers.get('content-type') ?? '';
	if (ct.includes('application/json')) {
		const body = (await request.json()) as { locale?: string };
		if (body.locale === 'en' || body.locale === 'id') locale = body.locale;
	} else {
		const form = await request.formData();
		const val = String(form.get('locale') ?? 'id');
		if (val === 'en' || val === 'id') locale = val;
	}

	cookies.set(LOCALE_COOKIE_NAME, locale, {
		path: '/',
		httpOnly: false,
		sameSite: 'lax',
		secure: isSecureCookie(),
		maxAge: 365 * 24 * 60 * 60
	});

	return new Response(JSON.stringify({ locale }), {
		status: 200,
		headers: { 'content-type': 'application/json' }
	});
};

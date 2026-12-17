// Copyright (C) 2026 Nusalaju Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { redirect } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getRepository } from '#lib/server/repositories/index.ts';
import { SESSION_COOKIE_NAME } from '#lib/server/auth/constants.ts';
import { clearSessionCookie, hashSessionToken } from '#lib/server/auth/session.ts';

export const POST: RequestHandler = async ({ cookies, request }) => {
	const rawToken = cookies.get(SESSION_COOKIE_NAME);
	if (rawToken) {
		const repo = getRepository();
		await repo.deleteSessionByTokenHash(hashSessionToken(rawToken)).catch(() => undefined);
	}
	clearSessionCookie(cookies, request);
	throw redirect(303, '/');
};

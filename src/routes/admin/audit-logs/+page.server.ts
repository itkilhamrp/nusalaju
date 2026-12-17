// Copyright (C) 2026 Transport Reservation Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { PageServerLoad } from './$types';
import { getRepository } from '#lib/server/repositories/index.ts';
import { parsePageParam } from '#lib/server/http.ts';

export const load: PageServerLoad = async ({ url }) => {
	const repo = getRepository();
	const action = url.searchParams.get('action')?.trim() || undefined;
	const page = parsePageParam(url);
	const logs = await repo.listAuditLogs({ action, page, pageSize: 30 });
	return { logs, action: action ?? '' };
};

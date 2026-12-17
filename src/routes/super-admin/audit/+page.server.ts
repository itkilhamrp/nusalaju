// Copyright (C) 2026 Transport Reservation Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { PageServerLoad } from './$types';
import { parsePageParam } from '#lib/server/http.ts';
import { getRepository } from '#lib/server/repositories/index.ts';

export const load: PageServerLoad = async ({ url }) => {
	const repo = getRepository();
	const page = parsePageParam(url);
	const action = url.searchParams.get('action')?.trim() || undefined;
	const logsPage = await repo.listAuditLogs({ action, page, pageSize: 30 });
	return {
		logsPage,
		filterAction: action ?? ''
	};
};

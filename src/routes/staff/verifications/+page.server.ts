// Copyright (C) 2026 Transport Reservation Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { PageServerLoad } from './$types';
import { getRepository } from '#lib/server/repositories/index.ts';

export const load: PageServerLoad = async () => {
	const repo = getRepository();
	const queue = await repo.listPendingVerifications();
	return { queue };
};

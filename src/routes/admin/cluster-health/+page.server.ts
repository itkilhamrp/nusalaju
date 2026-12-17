// Copyright (C) 2026 Transport Reservation Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { getEnv } from '#lib/server/config/env.ts';
import { checkClusterHealth, runLiveWriteReadProbe } from '#lib/server/db/client.ts';
import { checkLatestRelease } from '#lib/server/services/update-check.service.ts';
import { actionError } from '#lib/server/http.ts';

export const load: PageServerLoad = async () => {
	const env = getEnv();
	const [health, updateCheck] = await Promise.all([
		checkClusterHealth(),
		checkLatestRelease()
	]);
	return {
		appVersion: env.APP_VERSION,
		storageDriver: env.DATA_SOURCE,
		health,
		updateCheck
	};
};

export const actions: Actions = {
	probe: async ({ locals }) => {
		if (!locals.user) throw redirect(303, '/login');
		try {
			const probeResult = await runLiveWriteReadProbe();
			return { probeResult };
		} catch (err) {
			return actionError(err, locals.requestId);
		}
	}
};

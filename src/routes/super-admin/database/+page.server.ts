// Copyright (C) 2026 Transport Reservation Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { actionError } from '#lib/server/http.ts';
import {
	executeSafeReadOnlyQuery,
	getDatabaseActivity,
	getDatabaseDiagnostics,
	runDatabaseLiveProbe
} from '#lib/server/services/super-admin-db.service.ts';

export const load: PageServerLoad = async () => {
	const [diagnostics, activity] = await Promise.all([
		getDatabaseDiagnostics(),
		getDatabaseActivity()
	]);
	return { diagnostics, activity };
};

export const actions: Actions = {
	query: async ({ request, locals }) => {
		if (!locals.user || locals.user.role !== 'super_admin') {
			throw redirect(303, '/login');
		}
		const fd = await request.formData();
		const sqlText = String(fd.get('sql') ?? '');
		try {
			const queryResult = await executeSafeReadOnlyQuery(sqlText, locals.user.id);
			return { sqlText, queryResult };
		} catch (err) {
			return { ...actionError(err, locals.requestId), sqlText };
		}
	},

	probe: async ({ locals }) => {
		if (!locals.user || locals.user.role !== 'super_admin') {
			throw redirect(303, '/login');
		}
		try {
			const probeResult = await runDatabaseLiveProbe(locals.user.id);
			return { probeResult };
		} catch (err) {
			return actionError(err, locals.requestId);
		}
	}
};

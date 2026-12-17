// Copyright (C) 2026 Transport Reservation Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { actionError } from '#lib/server/http.ts';
import { executeSafeShellCommand } from '#lib/server/services/super-admin-shell.service.ts';

export const load: PageServerLoad = async () => {
	return {
		allowlistedCommands: [
			'help',
			'status',
			'memory',
			'traffic',
			'routes',
			'db stats',
			'probe',
			'ratelimit',
			'maintenance',
			'sessions',
			'sse',
			'env',
			'sweeper run',
			'audit tail 10'
		]
	};
};

export const actions: Actions = {
	exec: async ({ request, locals }) => {
		if (!locals.user || locals.user.role !== 'super_admin') {
			throw redirect(303, '/login');
		}
		const fd = await request.formData();
		const command = String(fd.get('command') ?? '');
		try {
			const shellResult = await executeSafeShellCommand(command, locals.user.id);
			return { shellResult };
		} catch (err) {
			return actionError(err, locals.requestId);
		}
	}
};

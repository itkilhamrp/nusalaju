// Copyright (C) 2026 Transport Reservation Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { error, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { getRepository } from '#lib/server/repositories/index.ts';
import { performCheckInService } from '#lib/server/services/checkin.service.ts';
import { actionError } from '#lib/server/http.ts';

export const load: PageServerLoad = async ({ params }) => {
	const repo = getRepository();
	const manifest = await repo.getTripManifest(params.tripId);
	if (!manifest) {
		throw error(404, 'TRIP_NOT_FOUND');
	}
	return manifest;
};

export const actions: Actions = {
	checkIn: async ({ request, locals }) => {
		if (!locals.user) throw redirect(303, '/login');
		const fd = await request.formData();
		const ticketCode = String(fd.get('ticketCode') ?? '').trim();
		try {
			const checkIn = await performCheckInService(ticketCode, locals.user.id);
			return { checkedInTicket: checkIn.ticketCode, checkedInName: checkIn.passengerName };
		} catch (err) {
			return actionError(err, locals.requestId);
		}
	}
};

// Copyright (C) 2026 Transport Reservation Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { getBusinessSettings, updateBusinessSettings } from '#lib/server/services/settings.service.ts';
import { actionError } from '#lib/server/http.ts';

export const load: PageServerLoad = async () => {
	const settings = await getBusinessSettings();
	return { settings };
};

export const actions: Actions = {
	default: async ({ request, locals }) => {
		if (!locals.user) throw redirect(303, '/login');
		const fd = await request.formData();
		try {
			await updateBusinessSettings(
				{
					operator_name: String(fd.get('operator_name') ?? ''),
					support_contact: String(fd.get('support_contact') ?? ''),
					bank_name: String(fd.get('bank_name') ?? ''),
					bank_account_number: String(fd.get('bank_account_number') ?? ''),
					bank_account_holder: String(fd.get('bank_account_holder') ?? ''),
					hold_minutes_bank_transfer: Number(fd.get('hold_minutes_bank_transfer') ?? 30),
					online_sales_close_minutes: Number(fd.get('online_sales_close_minutes') ?? 60),
					max_seats_per_booking: Number(fd.get('max_seats_per_booking') ?? 6),
					cancellation_cutoff_hours: Number(fd.get('cancellation_cutoff_hours') ?? 6),
					refund_percent: Number(fd.get('refund_percent') ?? 75)
				},
				locals.user.id
			);
			return { saved: true };
		} catch (err) {
			return actionError(err, locals.requestId);
		}
	}
};

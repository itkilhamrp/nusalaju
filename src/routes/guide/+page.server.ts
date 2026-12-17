// Copyright (C) 2026 Transport Reservation Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { PageServerLoad } from './$types';
import { getEnv } from '#lib/server/config/env.ts';
import { getBusinessSettings } from '#lib/server/services/settings.service.ts';

export const load: PageServerLoad = async () => {
	const [settings, env] = await Promise.all([getBusinessSettings(), Promise.resolve(getEnv())]);

	return {
		rules: {
			holdMinutesBankTransfer: settings.hold_minutes_bank_transfer,
			onlineSalesCloseMinutes: settings.online_sales_close_minutes,
			maxSeatsPerBooking: settings.max_seats_per_booking,
			cancellationCutoffHours: settings.cancellation_cutoff_hours,
			refundPercent: settings.refund_percent,
			operatorName: settings.operator_name,
			supportContact: settings.support_contact
		},
		isDemoMode: env.DATA_SOURCE === 'memory'
	};
};

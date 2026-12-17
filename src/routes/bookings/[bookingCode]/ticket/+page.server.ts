// Copyright (C) 2026 Transport Reservation Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { error, redirect } from '@sveltejs/kit';
import QRCode from 'qrcode';
import type { PageServerLoad } from './$types';
import { getRepository } from '#lib/server/repositories/index.ts';
import { getBusinessSettings } from '#lib/server/services/settings.service.ts';

export const load: PageServerLoad = async ({ params, locals }) => {
	if (!locals.user) {
		throw redirect(
			303,
			`/login?redirectTo=${encodeURIComponent(`/bookings/${params.bookingCode}/ticket`)}`
		);
	}
	const repo = getRepository();
	const booking = await repo.getBookingByCode(params.bookingCode);
	if (!booking) {
		throw error(404, 'BOOKING_NOT_FOUND');
	}
	const isOwner = booking.userId === locals.user.id;
	const isStaffOrAdmin = locals.user.role === 'staff' || locals.user.role === 'admin';
	if (!isOwner && !isStaffOrAdmin) {
		throw error(403, 'FORBIDDEN');
	}
	if (booking.status !== 'confirmed') {
		throw redirect(303, `/bookings/${booking.bookingCode}`);
	}

	const settings = await getBusinessSettings();

	const tickets = await Promise.all(
		booking.seats.map(async (seat) => {
			const code = seat.ticketCode ?? booking.bookingCode;
			const qrSvg = await QRCode.toString(code, {
				type: 'svg',
				margin: 1,
				width: 180,
				errorCorrectionLevel: 'M'
			});
			return {
				...seat,
				ticketCode: code,
				qrSvg
			};
		})
	);

	return {
		booking,
		settings,
		tickets
	};
};

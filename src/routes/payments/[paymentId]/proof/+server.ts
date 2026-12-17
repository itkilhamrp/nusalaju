// Copyright (C) 2026 Transport Reservation Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { RequestHandler } from './$types';
import { getRepository } from '#lib/server/repositories/index.ts';
import { readPaymentProofFile } from '#lib/server/services/uploads.service.ts';

export const GET: RequestHandler = async ({ params, locals }) => {
	if (!locals.user) {
		return new Response(JSON.stringify({ code: 'UNAUTHENTICATED' }), {
			status: 401,
			headers: { 'content-type': 'application/json' }
		});
	}

	const found = await getRepository().getPaymentById(params.paymentId);
	if (!found || !found.payment.proofFileName) {
		return new Response(JSON.stringify({ code: 'NOT_FOUND' }), {
			status: 404,
			headers: { 'content-type': 'application/json' }
		});
	}

	const isStaffOrAdmin = locals.user.role === 'staff' || locals.user.role === 'admin';
	const isOwner = found.booking.userId === locals.user.id;
	if (!isStaffOrAdmin && !isOwner) {
		// Return 404 to avoid confirming existence to other customers
		return new Response(JSON.stringify({ code: 'NOT_FOUND' }), {
			status: 404,
			headers: { 'content-type': 'application/json' }
		});
	}

	try {
		const { bytes, mime } = await readPaymentProofFile(found.payment.proofFileName);
		return new Response(bytes as unknown as BodyInit, {
			status: 200,
			headers: {
				'content-type': mime,
				'content-disposition': 'inline',
				'x-content-type-options': 'nosniff',
				'cache-control': 'private, no-store'
			}
		});
	} catch {
		return new Response(JSON.stringify({ code: 'NOT_FOUND' }), {
			status: 404,
			headers: { 'content-type': 'application/json' }
		});
	}
};

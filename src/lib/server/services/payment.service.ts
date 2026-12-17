// Copyright (C) 2026 Transport Reservation Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { AppError } from '../errors.ts';
import { getRepository } from '../repositories/index.ts';
import { savePaymentProofFile } from './uploads.service.ts';

export async function uploadProofService(
	bookingId: string,
	file: File,
	ownerUserId: string
) {
	const savedFileName = await savePaymentProofFile(file);
	const repo = getRepository();
	return repo.uploadPaymentProof(bookingId, savedFileName, ownerUserId);
}

export async function verifyPaymentService(
	paymentId: string,
	staffUserId: string,
	confirmedCheckbox: boolean
) {
	if (!confirmedCheckbox) {
		throw new AppError('VALIDATION_FAILED', 400);
	}
	const repo = getRepository();
	const booking = await repo.verifyPayment(paymentId, staffUserId);
	await repo.writeAuditLog({
		actorUserId: staffUserId,
		action: 'payment.verified',
		entityType: 'payment',
		entityId: paymentId,
		metadata: { bookingCode: booking.bookingCode, amountIdr: booking.totalAmountIdr }
	});
	return booking;
}

export async function rejectPaymentService(
	paymentId: string,
	staffUserId: string,
	reason: string
) {
	const trimmed = reason.trim();
	if (trimmed.length < 2 || trimmed.length > 200) {
		throw new AppError('VALIDATION_FAILED', 400);
	}
	const repo = getRepository();
	const settings = await repo.getSettings();
	const booking = await repo.rejectPayment(
		paymentId,
		staffUserId,
		trimmed,
		settings.hold_minutes_bank_transfer
	);
	await repo.writeAuditLog({
		actorUserId: staffUserId,
		action: 'payment.rejected',
		entityType: 'payment',
		entityId: paymentId,
		metadata: { bookingCode: booking.bookingCode, reason: trimmed }
	});
	return booking;
}

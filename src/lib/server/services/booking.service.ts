// Copyright (C) 2026 Transport Reservation Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { z } from 'zod';
import type { RefundChoice } from '#lib/domain/types.ts';
import { AppError } from '../errors.ts';
import { getRepository } from '../repositories/index.ts';
import { isBankConfigured } from './settings.service.ts';
import { normalizePhone } from './user.service.ts';

const phoneSchema = z
	.string()
	.transform((v) => normalizePhone(v))
	.refine((v) => /^[0-9]{8,15}$/.test(v), 'Invalid phone');

const seatEntrySchema = z.object({
	vehicleSeatId: z.string().min(1),
	passengerName: z.string().trim().min(2).max(80)
});

const onlineBookingSchema = z.object({
	tripId: z.string().min(1),
	contactName: z.string().trim().min(2).max(100),
	contactPhone: phoneSchema,
	contactEmail: z
		.string()
		.trim()
		.email()
		.nullable()
		.optional()
		.or(z.literal(''))
		.transform((v) => (v ? v.toLowerCase() : null)),
	idempotencyKey: z.string().trim().min(8).max(120),
	seats: z.array(seatEntrySchema).min(1)
});

const counterBookingSchema = z.object({
	tripId: z.string().min(1),
	contactName: z.string().trim().min(2).max(100),
	contactPhone: phoneSchema,
	contactEmail: z
		.string()
		.trim()
		.email()
		.nullable()
		.optional()
		.or(z.literal(''))
		.transform((v) => (v ? v.toLowerCase() : null)),
	cashReceived: z.literal(true),
	seats: z.array(seatEntrySchema).min(1)
});

export async function createOnlineBookingService(
	raw: Record<string, unknown>,
	customerUserId: string
) {
	const repo = getRepository();
	const settings = await repo.getSettings();
	if (!isBankConfigured(settings)) {
		throw new AppError('BANK_NOT_CONFIGURED', 503);
	}

	const parsed = onlineBookingSchema.safeParse(raw);
	if (!parsed.success) throw new AppError('VALIDATION_FAILED', 400, { issues: parsed.error.issues });

	if (parsed.data.seats.length > settings.max_seats_per_booking) {
		throw new AppError('VALIDATION_FAILED', 400, { maxSeats: settings.max_seats_per_booking });
	}

	return repo.createOnlineBooking({
		tripId: parsed.data.tripId,
		userId: customerUserId,
		contactName: parsed.data.contactName,
		contactPhone: parsed.data.contactPhone,
		contactEmail: parsed.data.contactEmail,
		seats: parsed.data.seats,
		idempotencyKey: parsed.data.idempotencyKey,
		holdMinutes: settings.hold_minutes_bank_transfer,
		onlineSalesCloseMinutes: settings.online_sales_close_minutes,
		maxSeatsPerBooking: settings.max_seats_per_booking
	});
}

export async function createCounterBookingService(
	raw: Record<string, unknown>,
	staffUserId: string
) {
	const repo = getRepository();
	const settings = await repo.getSettings();
	const parsed = counterBookingSchema.safeParse(raw);
	if (!parsed.success) throw new AppError('VALIDATION_FAILED', 400, { issues: parsed.error.issues });

	if (parsed.data.seats.length > settings.max_seats_per_booking) {
		throw new AppError('VALIDATION_FAILED', 400, { maxSeats: settings.max_seats_per_booking });
	}

	const booking = await repo.createCounterBooking({
		tripId: parsed.data.tripId,
		staffUserId,
		contactName: parsed.data.contactName,
		contactPhone: parsed.data.contactPhone,
		contactEmail: parsed.data.contactEmail,
		seats: parsed.data.seats,
		maxSeatsPerBooking: settings.max_seats_per_booking
	});

	await repo.writeAuditLog({
		actorUserId: staffUserId,
		action: 'booking.counter_created',
		entityType: 'booking',
		entityId: booking.id,
		metadata: { bookingCode: booking.bookingCode, totalAmountIdr: booking.totalAmountIdr }
	});

	return booking;
}

export async function cancelBookingByCustomerService(bookingId: string, customerUserId: string) {
	const repo = getRepository();
	const settings = await repo.getSettings();
	const cancelled = await repo.cancelBookingCustomer(
		bookingId,
		customerUserId,
		settings.cancellation_cutoff_hours,
		settings.refund_percent
	);
	await repo.writeAuditLog({
		actorUserId: customerUserId,
		action: 'booking.cancelled_by_customer',
		entityType: 'booking',
		entityId: cancelled.id,
		metadata: {
			bookingCode: cancelled.bookingCode,
			refundAmountIdr: cancelled.refundAmountIdr,
			refundStatus: cancelled.refundStatus
		}
	});
	return cancelled;
}

export async function cancelBookingByStaffService(
	bookingId: string,
	staffUserId: string,
	reason: string,
	refundChoice: RefundChoice
) {
	const trimmed = reason.trim();
	if (trimmed.length < 2 || trimmed.length > 200) {
		throw new AppError('VALIDATION_FAILED', 400);
	}
	if (!['full', 'policy', 'none'].includes(refundChoice)) {
		throw new AppError('VALIDATION_FAILED', 400);
	}
	const repo = getRepository();
	const settings = await repo.getSettings();
	const cancelled = await repo.cancelBookingStaff(
		bookingId,
		staffUserId,
		trimmed,
		refundChoice,
		settings.refund_percent
	);
	await repo.writeAuditLog({
		actorUserId: staffUserId,
		action: 'booking.cancelled_by_staff',
		entityType: 'booking',
		entityId: cancelled.id,
		metadata: {
			bookingCode: cancelled.bookingCode,
			reason: trimmed,
			refundChoice,
			refundAmountIdr: cancelled.refundAmountIdr
		}
	});
	return cancelled;
}

export async function markRefundPaidService(
	bookingId: string,
	staffUserId: string,
	refundNote: string
) {
	const trimmed = refundNote.trim();
	if (trimmed.length < 2 || trimmed.length > 200) {
		throw new AppError('VALIDATION_FAILED', 400);
	}
	const repo = getRepository();
	const updated = await repo.markRefundPaid(bookingId, staffUserId, trimmed);
	await repo.writeAuditLog({
		actorUserId: staffUserId,
		action: 'booking.refund_marked_paid',
		entityType: 'booking',
		entityId: updated.id,
		metadata: { bookingCode: updated.bookingCode, refundNote: trimmed }
	});
	return updated;
}

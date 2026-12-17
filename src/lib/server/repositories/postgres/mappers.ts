// Copyright (C) 2026 Transport Reservation Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import type {
	AuditLog,
	Booking,
	BookingSeat,
	BusinessSettings,
	Payment,
	RouteRecord,
	Session,
	Station,
	Trip,
	TripFare,
	User,
	Vehicle,
	VehicleSeat
} from '#lib/domain/types.ts';

export type Row = Record<string, any>;

export function mapUser(r: Row): User {
	return {
		id: String(r.id),
		email: String(r.email),
		fullName: String(r.full_name),
		phone: String(r.phone),
		passwordHash: String(r.password_hash),
		role: r.role,
		isActive: Boolean(r.is_active),
		mustChangePassword: Boolean(r.must_change_password),
		failedLoginCount: Number(r.failed_login_count),
		lockedUntil: r.locked_until ? new Date(r.locked_until) : null,
		createdAt: new Date(r.created_at),
		updatedAt: new Date(r.updated_at)
	};
}

export function mapSession(r: Row): Session {
	return {
		id: String(r.id),
		userId: String(r.user_id),
		tokenHash: String(r.token_hash),
		expiresAt: new Date(r.expires_at),
		lastSeenAt: new Date(r.last_seen_at),
		createdAt: new Date(r.created_at)
	};
}

export function mapStation(r: Row): Station {
	return {
		id: String(r.id),
		code: String(r.code),
		name: String(r.name),
		city: String(r.city),
		address: r.address ?? null,
		isActive: Boolean(r.is_active),
		createdAt: new Date(r.created_at),
		updatedAt: new Date(r.updated_at)
	};
}

export function mapRoute(r: Row): RouteRecord {
	return {
		id: String(r.id),
		originStationId: String(r.origin_station_id),
		destinationStationId: String(r.destination_station_id),
		isActive: Boolean(r.is_active),
		createdAt: new Date(r.created_at),
		updatedAt: new Date(r.updated_at)
	};
}

export function mapVehicle(r: Row): Vehicle {
	return {
		id: String(r.id),
		code: String(r.code),
		name: String(r.name),
		transportMode: r.transport_mode,
		layoutRows: Number(r.layout_rows),
		layoutColumns: Number(r.layout_columns),
		layoutAisleAfter: r.layout_aisle_after === null ? null : Number(r.layout_aisle_after),
		isActive: Boolean(r.is_active),
		createdAt: new Date(r.created_at),
		updatedAt: new Date(r.updated_at)
	};
}

export function mapVehicleSeat(r: Row): VehicleSeat {
	return {
		id: String(r.id),
		vehicleId: String(r.vehicle_id),
		seatLabel: String(r.seat_label),
		rowNumber: Number(r.row_number),
		columnNumber: Number(r.column_number),
		seatClass: r.seat_class,
		isActive: Boolean(r.is_active),
		createdAt: new Date(r.created_at)
	};
}

export function mapTrip(r: Row): Trip {
	return {
		id: String(r.id),
		routeId: String(r.route_id),
		vehicleId: String(r.vehicle_id),
		departureAt: new Date(r.departure_at),
		arrivalAt: new Date(r.arrival_at),
		status: r.status,
		cancelReason: r.cancel_reason ?? null,
		createdAt: new Date(r.created_at),
		updatedAt: new Date(r.updated_at)
	};
}

export function mapTripFare(r: Row): TripFare {
	return {
		tripId: String(r.trip_id),
		seatClass: r.seat_class,
		priceIdr: Number(r.price_idr)
	};
}

export function mapBooking(r: Row): Booking {
	return {
		id: String(r.id),
		bookingCode: String(r.booking_code),
		tripId: String(r.trip_id),
		userId: r.user_id ? String(r.user_id) : null,
		createdByUserId: String(r.created_by_user_id),
		channel: r.channel,
		contactName: String(r.contact_name),
		contactPhone: String(r.contact_phone),
		contactEmail: r.contact_email ?? null,
		status: r.status,
		totalAmountIdr: Number(r.total_amount_idr),
		expiresAt: r.expires_at ? new Date(r.expires_at) : null,
		idempotencyKey: r.idempotency_key ?? null,
		confirmedAt: r.confirmed_at ? new Date(r.confirmed_at) : null,
		cancelledAt: r.cancelled_at ? new Date(r.cancelled_at) : null,
		cancelledByUserId: r.cancelled_by_user_id ? String(r.cancelled_by_user_id) : null,
		cancelReason: r.cancel_reason ?? null,
		refundAmountIdr: Number(r.refund_amount_idr),
		refundStatus: r.refund_status,
		refundedAt: r.refunded_at ? new Date(r.refunded_at) : null,
		refundNote: r.refund_note ?? null,
		createdAt: new Date(r.created_at),
		updatedAt: new Date(r.updated_at)
	};
}

export function mapBookingSeat(r: Row): BookingSeat {
	return {
		id: String(r.id),
		bookingId: String(r.booking_id),
		tripId: String(r.trip_id),
		vehicleSeatId: String(r.vehicle_seat_id),
		seatLabel: r.seat_label ? String(r.seat_label) : undefined,
		seatClass: r.seat_class ?? undefined,
		passengerName: String(r.passenger_name),
		priceIdr: Number(r.price_idr),
		status: r.status,
		ticketCode: r.ticket_code ?? null,
		checkedInAt: r.checked_in_at ? new Date(r.checked_in_at) : null,
		checkedInByUserId: r.checked_in_by_user_id ? String(r.checked_in_by_user_id) : null,
		createdAt: new Date(r.created_at)
	};
}

export function mapPayment(r: Row): Payment {
	return {
		id: String(r.id),
		bookingId: String(r.booking_id),
		method: r.method,
		amountIdr: Number(r.amount_idr),
		status: r.status,
		proofFileName: r.proof_file_name ?? null,
		rejectReason: r.reject_reason ?? null,
		verifiedByUserId: r.verified_by_user_id ? String(r.verified_by_user_id) : null,
		verifiedAt: r.verified_at ? new Date(r.verified_at) : null,
		createdAt: new Date(r.created_at)
	};
}

export function mapSettings(rows: Array<{ key: string; value: string }>): BusinessSettings {
	const m = new Map(rows.map((r) => [r.key, r.value]));
	return {
		hold_minutes_bank_transfer: Number(m.get('hold_minutes_bank_transfer') ?? '60'),
		online_sales_close_minutes: Number(m.get('online_sales_close_minutes') ?? '60'),
		max_seats_per_booking: Number(m.get('max_seats_per_booking') ?? '6'),
		cancellation_cutoff_hours: Number(m.get('cancellation_cutoff_hours') ?? '24'),
		refund_percent: Number(m.get('refund_percent') ?? '100'),
		bank_name: m.get('bank_name') ?? '',
		bank_account_number: m.get('bank_account_number') ?? '',
		bank_account_holder: m.get('bank_account_holder') ?? '',
		operator_name: m.get('operator_name') ?? '',
		support_contact: m.get('support_contact') ?? ''
	};
}

export function mapAuditLog(r: Row): AuditLog {
	return {
		id: String(r.id),
		actorUserId: r.actor_user_id ? String(r.actor_user_id) : null,
		actorEmail: r.actor_email ?? null,
		action: String(r.action),
		entityType: String(r.entity_type),
		entityId: String(r.entity_id),
		metadata: (r.metadata ?? {}) as Record<string, unknown>,
		createdAt: new Date(r.created_at)
	};
}

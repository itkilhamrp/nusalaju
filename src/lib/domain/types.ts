// Copyright (C) 2026 Transport Reservation Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

export type UserRole = 'customer' | 'staff' | 'admin' | 'super_admin';
export type SupportClosedByRole = UserRole | 'system';
export type TransportMode = 'bus' | 'shuttle' | 'train' | 'ferry';
export type SeatClass = 'economy' | 'business' | 'executive';
export type TripStatus = 'scheduled' | 'cancelled';
export type BookingChannel = 'online' | 'counter';
export type BookingStatus =
	| 'pending_payment'
	| 'awaiting_verification'
	| 'confirmed'
	| 'cancelled'
	| 'expired';
export type BookingSeatStatus = 'active' | 'released';
export type PaymentMethod = 'bank_transfer' | 'cash';
export type PaymentStatus = 'pending' | 'verified' | 'rejected';
export type RefundStatus = 'none' | 'pending' | 'refunded';
export type RefundChoice = 'full' | 'policy' | 'none';
export type SeatDisplayState = 'available' | 'held' | 'sold' | 'unavailable';
export type Locale = 'id' | 'en';

export type ErrorCode =
	| 'VALIDATION_FAILED'
	| 'UNAUTHENTICATED'
	| 'FORBIDDEN'
	| 'NOT_FOUND'
	| 'INVALID_CREDENTIALS'
	| 'PASSWORD_MISMATCH'
	| 'PASSWORD_SAME_AS_CURRENT'
	| 'ACCOUNT_LOCKED'
	| 'EMAIL_TAKEN'
	| 'SEAT_UNAVAILABLE'
	| 'TRIP_NOT_BOOKABLE'
	| 'HOLD_EXPIRED'
	| 'BOOKING_STATE_INVALID'
	| 'BOOKING_NOT_CANCELLABLE'
	| 'BANK_NOT_CONFIGURED'
	| 'PAYMENT_PROOF_INVALID'
	| 'TICKET_NOT_VALID'
	| 'TICKET_ALREADY_CHECKED_IN'
	| 'TICKET_ALREADY_CLAIMED'
	| 'TICKET_ASSIGNED_TO_OTHER'
	| 'TICKET_NOT_CLAIMED'
	| 'TICKET_CLOSED'
	| 'TICKET_ALREADY_RATED'
	| 'ACTIVE_SUPPORT_TICKET_EXISTS'
	| 'TAKEOVER_REQUEST_PENDING'
	| 'TAKEOVER_REQUEST_NOT_FOUND'
	| 'TAKEOVER_ESCALATION_NOT_READY'
	| 'SUPPORT_SELF_CLAIM_FORBIDDEN'
	| 'CONFLICT'
	| 'SQL_QUERY_FORBIDDEN'
	| 'SHELL_COMMAND_UNKNOWN'
	| 'LAST_SUPER_ADMIN'
	| 'RATE_LIMITED'
	| 'INTERNAL';

export interface User {
	id: string;
	email: string;
	fullName: string;
	phone: string;
	passwordHash: string;
	role: UserRole;
	isActive: boolean;
	mustChangePassword: boolean;
	failedLoginCount: number;
	lockedUntil: Date | null;
	createdAt: Date;
	updatedAt: Date;
}

export type SafeUser = Omit<User, 'passwordHash'>;

export interface Session {
	id: string;
	userId: string;
	tokenHash: string;
	expiresAt: Date;
	lastSeenAt: Date;
	createdAt: Date;
}

export interface Station {
	id: string;
	code: string;
	name: string;
	city: string;
	address: string | null;
	isActive: boolean;
	createdAt: Date;
	updatedAt: Date;
}

export interface RouteRecord {
	id: string;
	originStationId: string;
	destinationStationId: string;
	isActive: boolean;
	createdAt: Date;
	updatedAt: Date;
	originStation?: Station;
	destinationStation?: Station;
}

export interface Vehicle {
	id: string;
	code: string;
	name: string;
	transportMode: TransportMode;
	layoutRows: number;
	layoutColumns: number;
	layoutAisleAfter: number | null;
	isActive: boolean;
	createdAt: Date;
	updatedAt: Date;
}

export interface VehicleSeat {
	id: string;
	vehicleId: string;
	seatLabel: string;
	rowNumber: number;
	columnNumber: number;
	seatClass: SeatClass;
	isActive: boolean;
	createdAt: Date;
}

export interface TripFare {
	tripId: string;
	seatClass: SeatClass;
	priceIdr: number;
}

export interface Trip {
	id: string;
	routeId: string;
	vehicleId: string;
	departureAt: Date;
	arrivalAt: Date;
	status: TripStatus;
	cancelReason: string | null;
	createdAt: Date;
	updatedAt: Date;
}

export interface TripSummary extends Trip {
	originStation: Station;
	destinationStation: Station;
	vehicle: Vehicle;
	fares: TripFare[];
	minPriceIdr: number;
	availableByClass: Record<SeatClass, number>;
	totalActiveSeats: number;
}

export interface Booking {
	id: string;
	bookingCode: string;
	tripId: string;
	userId: string | null;
	createdByUserId: string;
	channel: BookingChannel;
	contactName: string;
	contactPhone: string;
	contactEmail: string | null;
	status: BookingStatus;
	totalAmountIdr: number;
	expiresAt: Date | null;
	idempotencyKey: string | null;
	confirmedAt: Date | null;
	cancelledAt: Date | null;
	cancelledByUserId: string | null;
	cancelReason: string | null;
	refundAmountIdr: number;
	refundStatus: RefundStatus;
	refundedAt: Date | null;
	refundNote: string | null;
	createdAt: Date;
	updatedAt: Date;
}

export interface BookingSeat {
	id: string;
	bookingId: string;
	tripId: string;
	vehicleSeatId: string;
	seatLabel?: string;
	seatClass?: SeatClass;
	passengerName: string;
	priceIdr: number;
	status: BookingSeatStatus;
	ticketCode: string | null;
	checkedInAt: Date | null;
	checkedInByUserId: string | null;
	createdAt: Date;
}

export interface Payment {
	id: string;
	bookingId: string;
	method: PaymentMethod;
	amountIdr: number;
	status: PaymentStatus;
	proofFileName: string | null;
	rejectReason: string | null;
	verifiedByUserId: string | null;
	verifiedAt: Date | null;
	createdAt: Date;
}

export interface BookingDetail extends Booking {
	trip: TripSummary;
	seats: BookingSeat[];
	payments: Payment[];
}

export interface BusinessSettings {
	hold_minutes_bank_transfer: number;
	online_sales_close_minutes: number;
	max_seats_per_booking: number;
	cancellation_cutoff_hours: number;
	refund_percent: number;
	bank_name: string;
	bank_account_number: string;
	bank_account_holder: string;
	operator_name: string;
	support_contact: string;
}

export interface AuditLog {
	id: string;
	actorUserId: string | null;
	actorEmail?: string | null;
	action: string;
	entityType: string;
	entityId: string;
	metadata: Record<string, unknown>;
	createdAt: Date;
}

export interface PaginatedResult<T> {
	items: T[];
	page: number;
	pageSize: number;
	total: number;
	totalPages: number;
}

export interface ActiveSessionSummary {
	id: string;
	userId: string;
	userEmail: string;
	userFullName: string;
	userRole: UserRole;
	createdAt: Date;
	lastSeenAt: Date;
	expiresAt: Date;
}

export interface DatabaseTableStat {
	tableName: string;
	rowCount: number;
	totalBytes: number | null;
}

export interface SafeQueryResult {
	columns: string[];
	rows: Record<string, unknown>[];
	rowCount: number;
	durationMs: number;
	truncated: boolean;
	engine: 'postgres' | 'memory';
}

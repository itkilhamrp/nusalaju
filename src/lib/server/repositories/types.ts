// Copyright (C) 2026 Transport Reservation Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { DepartureTimeWindow, TripSortBy } from '#lib/domain/trip-search.ts';
import type {
	SupportCategory,
	SupportPriority,
	SupportTicketDetail,
	SupportTicketStatus,
	SupportTicketSummary
} from '#lib/domain/support.ts';
import type {
	ActiveSessionSummary,
	AuditLog,
	DatabaseTableStat,
	Booking,
	BookingChannel,
	BookingDetail,
	BookingSeat,
	BookingStatus,
	BusinessSettings,
	PaginatedResult,
	Payment,
	RefundChoice,
	RouteRecord,
	SeatClass,
	SeatDisplayState,
	Session,
	Station,
	SupportClosedByRole,
	TransportMode,
	Trip,
	TripFare,
	TripSummary,
	User,
	UserRole,
	Vehicle,
	VehicleSeat
} from '#lib/domain/types.ts';
import type { GeneratedSeatSpec } from '#lib/domain/layout.ts';

export interface SeatMapItem {
	seat: VehicleSeat;
	displayState: SeatDisplayState;
	priceIdr: number;
}

export interface CreateBookingSeatInput {
	vehicleSeatId: string;
	passengerName: string;
}

export interface CreateOnlineBookingInput {
	tripId: string;
	userId: string;
	contactName: string;
	contactPhone: string;
	contactEmail: string | null;
	seats: CreateBookingSeatInput[];
	idempotencyKey: string;
	holdMinutes: number;
	onlineSalesCloseMinutes: number;
	maxSeatsPerBooking: number;
}

export interface CreateCounterBookingInput {
	tripId: string;
	staffUserId: string;
	contactName: string;
	contactPhone: string;
	contactEmail: string | null;
	seats: CreateBookingSeatInput[];
	maxSeatsPerBooking: number;
}

export interface SalesReportRow {
	day: string;
	routeLabel: string;
	bookingsConfirmed: number;
	ticketsSold: number;
	grossIdr: number;
	refundsIdr: number;
	netIdr: number;
}

export interface OccupancyReportRow {
	tripId: string;
	departureAt: Date;
	routeLabel: string;
	vehicleName: string;
	activeSeats: number;
	seatsSold: number;
	occupancyPercent: number;
}

export interface TripManifestRow {
	seatLabel: string;
	seatClass: SeatClass;
	passengerName: string;
	bookingCode: string;
	ticketCode: string;
	checkedInAt: Date | null;
}

export interface VerificationQueueItem {
	payment: Payment;
	booking: Booking;
	trip: TripSummary;
}

export interface CheckInResult {
	bookingCode: string;
	ticketCode: string;
	passengerName: string;
	seatLabel: string;
	routeLabel: string;
	departureAt: Date;
	checkedInAt: Date;
}


export interface CreateSupportTicketInput {
	userId: string;
	bookingId: string | null;
	bookingCode: string | null;
	category: SupportCategory;
	subject: string;
	message: string;
	priority?: SupportPriority;
}

export interface AddSupportMessageInput {
	ticketId: string;
	senderUserId: string;
	senderRole: UserRole;
	body: string;
	messageType?: 'text' | 'system';
}

export type SupportAssigneeFilter = 'unassigned' | 'mine' | 'others';

export interface ExpireStaleSupportTicketsInput {
	queueTimeoutMinutes: number;
	resolveTimeoutMinutes: number;
	now?: Date;
	queueCloseReason: string;
	queueSystemMessage: string;
	resolveCloseReason: string;
	resolveSystemMessage: string;
}

export interface SupportRepositoryMethods {
	createSupportTicket(input: CreateSupportTicketInput): Promise<SupportTicketDetail>;
	findActiveSupportTicketByUser(userId: string): Promise<SupportTicketSummary | null>;
	expireStaleSupportTickets(input: ExpireStaleSupportTicketsInput): Promise<SupportTicketDetail[]>;
	listUserSupportTickets(
		userId: string,
		status: SupportTicketStatus | undefined,
		page: number,
		pageSize: number
	): Promise<PaginatedResult<SupportTicketSummary>>;
	listStaffSupportTickets(filter: {
		status?: SupportTicketStatus;
		category?: SupportCategory;
		assignee?: SupportAssigneeFilter;
		viewerUserId?: string;
		query?: string;
		page: number;
		pageSize: number
	}): Promise<PaginatedResult<SupportTicketSummary>>;
	getSupportTicketByCode(ticketCode: string): Promise<SupportTicketDetail | null>;
	addSupportMessage(input: AddSupportMessageInput): Promise<SupportTicketDetail>;
	claimSupportTicket(
		ticketId: string,
		staffUserId: string,
		systemMessage: string
	): Promise<SupportTicketDetail>;
	takeoverSupportTicket(
		ticketId: string,
		newStaffUserId: string,
		systemMessage: string
	): Promise<SupportTicketDetail>;
	requestSupportTicketTakeover(
		ticketId: string,
		requesterStaffId: string,
		reason?: string | null
	): Promise<SupportTicketDetail>;
	approveSupportTicketTakeover(
		ticketId: string,
		ownerStaffId: string,
		systemMessage: string
	): Promise<SupportTicketDetail>;
	rejectSupportTicketTakeover(
		ticketId: string,
		ownerStaffId: string
	): Promise<SupportTicketDetail>;
	cancelSupportTicketTakeover(
		ticketId: string,
		requesterStaffId: string
	): Promise<SupportTicketDetail>;
	releaseSupportTicket(
		ticketId: string,
		actorUserId: string,
		systemMessage: string
	): Promise<SupportTicketDetail>;
	resolveSupportTicket(
		ticketId: string,
		actorUserId: string,
		systemMessage: string
	): Promise<SupportTicketDetail>;
	reopenSupportTicket(
		ticketId: string,
		actorUserId: string,
		systemMessage: string
	): Promise<SupportTicketDetail>;
	closeSupportTicket(input: {
		ticketId: string;
		actorUserId: string;
		actorRole: SupportClosedByRole;
		closeReason: string | null;
		systemMessage: string;
	}): Promise<SupportTicketDetail>;
	rateSupportTicket(input: {
		ticketId: string;
		customerUserId: string;
		rating: number;
		comment: string | null;
		systemMessage: string;
	}): Promise<SupportTicketDetail>;
	updateSupportTicketStatus(
		ticketId: string,
		status: SupportTicketStatus,
		assignedStaffId?: string | null
	): Promise<SupportTicketDetail>;
	countOpenSupportTickets(): Promise<number>;
}

export interface AppRepository extends SupportRepositoryMethods {
	// Users & Sessions (RW)
	findUserById(id: string): Promise<User | null>;
	findUserByEmail(email: string): Promise<User | null>;
	createUser(input: {
		email: string;
		fullName: string;
		phone: string;
		passwordHash: string;
		role: UserRole;
		mustChangePassword: boolean;
	}): Promise<User>;
	updateUserLoginFailure(userId: string, failedCount: number, lockedUntil: Date | null): Promise<void>;
	resetUserLoginFailure(userId: string): Promise<void>;
	updateUserPassword(userId: string, passwordHash: string, mustChangePassword: boolean): Promise<void>;
	updateUserProfile(userId: string, fullName: string, phone: string): Promise<User>;
	updateUserAdmin(
		userId: string,
		patch: { fullName?: string; phone?: string; role?: UserRole; isActive?: boolean }
	): Promise<User>;
	countActiveAdmins(): Promise<number>;
	countActiveSuperAdmins(): Promise<number>;
	listActiveSessions(limit?: number): Promise<ActiveSessionSummary[]>;
	deleteSessionById(sessionId: string): Promise<boolean>;
	getTableStats(): Promise<DatabaseTableStat[]>;
	inspectMemoryTable?(tableName: string, limit: number): Record<string, unknown>[];
	listUsers(page: number, pageSize: number): Promise<PaginatedResult<User>>;

	createSession(userId: string, tokenHash: string, expiresAt: Date): Promise<Session>;
	findSessionByTokenHash(tokenHash: string): Promise<{ session: Session; user: User } | null>;
	touchSession(sessionId: string, lastSeenAt: Date, expiresAt: Date): Promise<void>;
	deleteSessionByTokenHash(tokenHash: string): Promise<void>;
	deleteUserSessions(userId: string): Promise<void>;

	// Settings
	getSettings(): Promise<BusinessSettings>;
	updateSettings(patch: Partial<Record<keyof BusinessSettings, string>>, actorUserId: string): Promise<BusinessSettings>;

	// Master data (RO for lists, RW for writes)
	listStations(onlyActive?: boolean): Promise<Station[]>;
	createStation(input: { code: string; name: string; city: string; address: string | null }): Promise<Station>;
	updateStation(id: string, input: { name: string; city: string; address: string | null; isActive: boolean }): Promise<Station>;

	listRoutes(onlyActive?: boolean): Promise<RouteRecord[]>;
	createRoute(originStationId: string, destinationStationId: string): Promise<RouteRecord>;
	updateRoute(id: string, isActive: boolean): Promise<RouteRecord>;

	listVehicles(onlyActive?: boolean): Promise<Vehicle[]>;
	getVehicleWithSeats(vehicleId: string): Promise<{ vehicle: Vehicle; seats: VehicleSeat[]; hasTrips: boolean } | null>;
	createVehicleWithSeats(
		input: {
			code: string;
			name: string;
			transportMode: TransportMode;
			layoutRows: number;
			layoutColumns: number;
			layoutAisleAfter: number | null;
		},
		seats: GeneratedSeatSpec[]
	): Promise<{ vehicle: Vehicle; seats: VehicleSeat[] }>;
	updateVehicle(id: string, input: { name: string; isActive: boolean }): Promise<Vehicle>;
	toggleVehicleSeat(seatId: string, isActive: boolean): Promise<VehicleSeat>;

	// Trips
	searchTrips(input: {
		originStationId?: string;
		destinationStationId?: string;
		dateStartUtc?: Date;
		dateEndUtc?: Date;
		transportMode?: TransportMode;
		minSeats?: number;
		seatClass?: SeatClass;
		departureWindow?: DepartureTimeWindow;
		sortBy?: TripSortBy;
		timeZone?: string;
		page: number;
		pageSize: number;
	}): Promise<PaginatedResult<TripSummary>>;
	listTripsAdmin(input: {
		status?: 'scheduled' | 'cancelled';
		page: number;
		pageSize: number;
	}): Promise<PaginatedResult<TripSummary>>;
	listTodayTrips(dayStartUtc: Date, dayEndUtc: Date): Promise<TripSummary[]>;
	getTripSummary(tripId: string): Promise<TripSummary | null>;
	getTripSeatMap(tripId: string): Promise<{ trip: TripSummary; seats: SeatMapItem[] } | null>;
	createTrip(input: {
		routeId: string;
		vehicleId: string;
		departureAt: Date;
		arrivalAt: Date;
		fares: Array<{ seatClass: SeatClass; priceIdr: number }>;
	}): Promise<Trip>;
	createTripsBulk(
		trips: Array<{
			routeId: string;
			vehicleId: string;
			departureAt: Date;
			arrivalAt: Date;
			fares: Array<{ seatClass: SeatClass; priceIdr: number }>;
		}>
	): Promise<{ created: Trip[]; skippedDepartures: Date[] }>;
	findVehicleOverlappingTrips(vehicleId: string, intervals: Array<{ start: Date; end: Date }>): Promise<Date[]>;
	updateTrip(
		tripId: string,
		input: {
			routeId?: string;
			vehicleId?: string;
			departureAt?: Date;
			arrivalAt?: Date;
			fares: Array<{ seatClass: SeatClass; priceIdr: number }>;
		}
	): Promise<Trip>;
	cancelTrip(tripId: string, cancelReason: string, actorUserId: string): Promise<{ cancelledBookings: number }>;

	// Bookings & Payments (all RW)
	createOnlineBooking(input: CreateOnlineBookingInput): Promise<BookingDetail>;
	createCounterBooking(input: CreateCounterBookingInput): Promise<BookingDetail>;
	getBookingByCode(bookingCode: string): Promise<BookingDetail | null>;
	getBookingById(bookingId: string): Promise<BookingDetail | null>;
	listUserBookings(userId: string, status: BookingStatus | undefined, page: number, pageSize: number): Promise<PaginatedResult<BookingDetail>>;
	searchBookingsStaff(input: {
		query?: string;
		status?: BookingStatus;
		page: number;
		pageSize: number;
	}): Promise<PaginatedResult<BookingDetail>>;

	uploadPaymentProof(bookingId: string, proofFileName: string, ownerUserId: string): Promise<Payment>;
	getPaymentById(paymentId: string): Promise<{ payment: Payment; booking: BookingDetail } | null>;
	listPendingVerifications(): Promise<VerificationQueueItem[]>;
	verifyPayment(paymentId: string, staffUserId: string): Promise<BookingDetail>;
	rejectPayment(paymentId: string, staffUserId: string, reason: string, holdMinutes: number): Promise<BookingDetail>;

	cancelBookingCustomer(
		bookingId: string,
		ownerUserId: string,
		cutoffHours: number,
		refundPercent: number
	): Promise<BookingDetail>;
	cancelBookingStaff(
		bookingId: string,
		staffUserId: string,
		reason: string,
		refundChoice: RefundChoice,
		refundPercent: number
	): Promise<BookingDetail>;
	markRefundPaid(bookingId: string, staffUserId: string, refundNote: string): Promise<BookingDetail>;

	// Check-in & Manifest (RW)
	checkInTicket(ticketCode: string, staffUserId: string): Promise<CheckInResult>;
	getTripManifest(tripId: string): Promise<{ trip: TripSummary; rows: TripManifestRow[] } | null>;

	// Sweeper (RW)
	expireStaleBookings(): Promise<number>;

	// Reports & Audit (RO with fallback)
	getSalesReport(startUtc: Date, endUtc: Date, timeZone: string): Promise<SalesReportRow[]>;
	getOccupancyReport(startUtc: Date, endUtc: Date): Promise<OccupancyReportRow[]>;
	writeAuditLog(input: {
		actorUserId: string | null;
		action: string;
		entityType: string;
		entityId: string;
		metadata?: Record<string, unknown>;
	}): Promise<void>;
	listAuditLogs(input: {
		action?: string;
		actorUserId?: string;
		startUtc?: Date;
		endUtc?: Date;
		page: number;
		pageSize: number;
	}): Promise<PaginatedResult<AuditLog>>;
}

export type BookingChannelFilter = BookingChannel;

// Copyright (C) 2026 Transport Reservation Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { filterAndSortTrips } from '#lib/domain/trip-search.ts';
import { randomUUID } from 'node:crypto';
import type {
	AuditLog,
	Booking,
	BookingDetail,
	BookingSeat,
	BookingStatus,
	BusinessSettings,
	PaginatedResult,
	Payment,
	RefundChoice,
	RouteRecord,
	SeatClass,
	Session,
	Station,
	TransportMode,
	Trip,
	TripSummary,
	User,
	UserRole,
	Vehicle,
	VehicleSeat
} from '#lib/domain/types.ts';
import { canTransitionBooking, isTerminalBookingStatus } from '#lib/domain/booking-state.ts';
import { calculateBookingPricing } from '#lib/domain/pricing.ts';
import {
	calculatePolicyRefund,
	calculateStaffRefund,
	isWithinCustomerCancellationCutoff
} from '#lib/domain/refund.ts';
import { evaluateSeatDisplayState } from '#lib/domain/seat-availability.ts';
import { generateBookingCode, generateTicketCode, normalizeLookupCode } from '#lib/domain/codes.ts';
import { formatZonedDate } from '#lib/domain/time.ts';
import type { GeneratedSeatSpec } from '#lib/domain/layout.ts';
import { AppError } from '../../errors.ts';
import type {
	AppRepository,
	CheckInResult,
	CreateCounterBookingInput,
	CreateOnlineBookingInput,
	OccupancyReportRow,
	SalesReportRow,
	SeatMapItem,
	TripManifestRow,
	VerificationQueueItem
} from '../types.ts';
import { createMemorySupportMethods } from './support.ts';
import { createSeededMemoryStore, type MemoryStore } from './seed.ts';

function paginate<T>(items: T[], page: number, pageSize: number): PaginatedResult<T> {
	const total = items.length;
	const totalPages = Math.max(1, Math.ceil(total / pageSize));
	const safePage = Math.max(1, Math.min(page, totalPages));
	const start = (safePage - 1) * pageSize;
	return {
		items: items.slice(start, start + pageSize),
		page: safePage,
		pageSize,
		total,
		totalPages
	};
}

export function createMemoryRepository(existingStore?: MemoryStore): AppRepository {
	const store = existingStore ?? createSeededMemoryStore();

	function uniqueBookingCode(): string {
		for (let i = 0; i < 5; i++) {
			const code = generateBookingCode();
			let clash = false;
			for (const b of store.bookings.values()) {
				if (b.bookingCode === code) {
					clash = true;
					break;
				}
			}
			if (!clash) return code;
		}
		throw new AppError('CONFLICT', 409);
	}

	function uniqueTicketCode(): string {
		for (let i = 0; i < 5; i++) {
			const code = generateTicketCode();
			let clash = false;
			for (const bs of store.bookingSeats.values()) {
				if (bs.ticketCode === code) {
					clash = true;
					break;
				}
			}
			if (!clash) return code;
		}
		throw new AppError('CONFLICT', 409);
	}

	function releaseSeatsForBooking(bookingId: string): void {
		for (const bs of store.bookingSeats.values()) {
			if (bs.bookingId === bookingId) {
				bs.status = 'released';
			}
		}
	}

	function expireStaleForTrip(tripId: string, now: Date): number {
		let count = 0;
		for (const b of store.bookings.values()) {
			if (b.tripId !== tripId) continue;
			if (b.status === 'pending_payment' && b.expiresAt && b.expiresAt.getTime() <= now.getTime()) {
				b.status = 'expired';
				b.updatedAt = now;
				releaseSeatsForBooking(b.id);
				count++;
			}
		}
		return count;
	}

	function buildTripSummary(trip: Trip, now: Date = new Date()): TripSummary {
		const route = store.routes.get(trip.routeId)!;
		const originStation = store.stations.get(route.originStationId)!;
		const destinationStation = store.stations.get(route.destinationStationId)!;
		const vehicle = store.vehicles.get(trip.vehicleId)!;
		const fares = store.tripFares.get(trip.id) ?? [];

		const seats = [...store.vehicleSeats.values()].filter((s) => s.vehicleId === vehicle.id);
		const occupancyBySeatId = new Map<string, { bookingSeat: BookingSeat; booking: Booking }>();
		for (const bs of store.bookingSeats.values()) {
			if (bs.tripId === trip.id && bs.status === 'active') {
				const booking = store.bookings.get(bs.bookingId);
				if (booking) occupancyBySeatId.set(bs.vehicleSeatId, { bookingSeat: bs, booking });
			}
		}

		const availableByClass: Record<SeatClass, number> = {
			economy: 0,
			business: 0,
			executive: 0
		};
		let totalActiveSeats = 0;

		for (const seat of seats) {
			if (seat.isActive) totalActiveSeats++;
			const occ = occupancyBySeatId.get(seat.id);
			const state = evaluateSeatDisplayState(
				seat.isActive,
				occ
					? {
							seatStatus: occ.bookingSeat.status,
							bookingStatus: occ.booking.status,
							expiresAt: occ.booking.expiresAt
						}
					: null,
				now
			);
			if (state === 'available') {
				availableByClass[seat.seatClass]++;
			}
		}

		const minPriceIdr = fares.length > 0 ? Math.min(...fares.map((f) => f.priceIdr)) : 0;

		return {
			...trip,
			originStation,
			destinationStation,
			vehicle,
			fares,
			minPriceIdr,
			availableByClass,
			totalActiveSeats
		};
	}

	function buildBookingDetail(booking: Booking): BookingDetail {
		const trip = store.trips.get(booking.tripId)!;
		const seats = [...store.bookingSeats.values()]
			.filter((bs) => bs.bookingId === booking.id)
			.map((bs) => {
				const vs = store.vehicleSeats.get(bs.vehicleSeatId);
				return {
					...bs,
					seatLabel: vs?.seatLabel,
					seatClass: vs?.seatClass
				};
			})
			.sort((a, b) => (a.seatLabel ?? '').localeCompare(b.seatLabel ?? ''));

		const payments = [...store.payments.values()]
			.filter((p) => p.bookingId === booking.id)
			.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());

		return {
			...booking,
			trip: buildTripSummary(trip),
			seats,
			payments
		};
	}

	function hasOverlappingTrip(
		vehicleId: string,
		start: Date,
		end: Date,
		excludeTripId?: string
	): boolean {
		for (const t of store.trips.values()) {
			if (t.vehicleId !== vehicleId || t.status === 'cancelled') continue;
			if (excludeTripId && t.id === excludeTripId) continue;
			if (t.departureAt.getTime() < end.getTime() && t.arrivalAt.getTime() > start.getTime()) {
				return true;
			}
		}
		return false;
	}

	return {
		async findUserById(id) {
			return store.users.get(id) ?? null;
		},

		async findUserByEmail(email) {
			const lower = email.trim().toLowerCase();
			for (const u of store.users.values()) {
				if (u.email.toLowerCase() === lower) return u;
			}
			return null;
		},

		async createUser(input) {
			const lower = input.email.trim().toLowerCase();
			for (const u of store.users.values()) {
				if (u.email.toLowerCase() === lower) {
					throw new AppError('EMAIL_TAKEN', 409);
				}
			}
			const now = new Date();
			const user: User = {
				id: randomUUID(),
				email: lower,
				fullName: input.fullName,
				phone: input.phone,
				passwordHash: input.passwordHash,
				role: input.role,
				isActive: true,
				mustChangePassword: input.mustChangePassword,
				failedLoginCount: 0,
				lockedUntil: null,
				createdAt: now,
				updatedAt: now
			};
			store.users.set(user.id, user);
			return user;
		},

		async updateUserLoginFailure(userId, failedCount, lockedUntil) {
			const u = store.users.get(userId);
			if (!u) return;
			u.failedLoginCount = failedCount;
			u.lockedUntil = lockedUntil;
			u.updatedAt = new Date();
		},

		async resetUserLoginFailure(userId) {
			const u = store.users.get(userId);
			if (!u) return;
			u.failedLoginCount = 0;
			u.lockedUntil = null;
			u.updatedAt = new Date();
		},

		async updateUserPassword(userId, passwordHash, mustChangePassword) {
			const u = store.users.get(userId);
			if (!u) throw new AppError('NOT_FOUND', 404);
			u.passwordHash = passwordHash;
			u.mustChangePassword = mustChangePassword;
			u.updatedAt = new Date();
		},

		async updateUserProfile(userId, fullName, phone) {
			const u = store.users.get(userId);
			if (!u) throw new AppError('NOT_FOUND', 404);
			u.fullName = fullName;
			u.phone = phone;
			u.updatedAt = new Date();
			return u;
		},

		async updateUserAdmin(userId, patch) {
			const u = store.users.get(userId);
			if (!u) throw new AppError('NOT_FOUND', 404);
			if (patch.fullName !== undefined) u.fullName = patch.fullName;
			if (patch.phone !== undefined) u.phone = patch.phone;
			if (patch.role !== undefined) u.role = patch.role;
			if (patch.isActive !== undefined) u.isActive = patch.isActive;
			u.updatedAt = new Date();
			return u;
		},

		async countActiveAdmins() {
			let n = 0;
			for (const u of store.users.values()) {
				if (u.role === 'admin' && u.isActive) n++;
			}
			return n;
		},

		async countActiveSuperAdmins() {
			let n = 0;
			for (const u of store.users.values()) {
				if (u.role === 'super_admin' && u.isActive) n++;
			}
			return n;
		},

		async listActiveSessions(limit = 100) {
			const now = Date.now();
			const items = [];
			for (const s of store.sessions.values()) {
				if (s.expiresAt.getTime() <= now) continue;
				const u = store.users.get(s.userId);
				if (!u) continue;
				items.push({
					id: s.id,
					userId: u.id,
					userEmail: u.email,
					userFullName: u.fullName,
					userRole: u.role,
					createdAt: s.createdAt,
					lastSeenAt: s.lastSeenAt,
					expiresAt: s.expiresAt
				});
			}
			items.sort((a, b) => b.lastSeenAt.getTime() - a.lastSeenAt.getTime());
			return items.slice(0, Math.max(1, Math.min(limit, 500)));
		},

		async deleteSessionById(sessionId) {
			return store.sessions.delete(sessionId);
		},

		async getTableStats() {
			return [
				{ tableName: 'users', rowCount: store.users.size, totalBytes: null },
				{ tableName: 'sessions', rowCount: store.sessions.size, totalBytes: null },
				{ tableName: 'stations', rowCount: store.stations.size, totalBytes: null },
				{ tableName: 'routes', rowCount: store.routes.size, totalBytes: null },
				{ tableName: 'vehicles', rowCount: store.vehicles.size, totalBytes: null },
				{ tableName: 'vehicle_seats', rowCount: store.vehicleSeats.size, totalBytes: null },
				{ tableName: 'trips', rowCount: store.trips.size, totalBytes: null },
				{ tableName: 'bookings', rowCount: store.bookings.size, totalBytes: null },
				{ tableName: 'booking_seats', rowCount: store.bookingSeats.size, totalBytes: null },
				{ tableName: 'payments', rowCount: store.payments.size, totalBytes: null },
				{ tableName: 'support_tickets', rowCount: store.supportTickets.size, totalBytes: null },
				{ tableName: 'support_messages', rowCount: store.supportMessages.length, totalBytes: null },
				{ tableName: 'audit_logs', rowCount: store.auditLogs.length, totalBytes: null }
			];
		},

		inspectMemoryTable(tableName, limit) {
			const safeLimit = Math.max(1, Math.min(limit, 100));
			const tableMap: Record<string, () => unknown[]> = {
				users: () => [...store.users.values()],
				sessions: () => [...store.sessions.values()],
				stations: () => [...store.stations.values()],
				routes: () => [...store.routes.values()],
				vehicles: () => [...store.vehicles.values()],
				vehicle_seats: () => [...store.vehicleSeats.values()],
				trips: () => [...store.trips.values()],
				bookings: () => [...store.bookings.values()],
				booking_seats: () => [...store.bookingSeats.values()],
				payments: () => [...store.payments.values()],
				support_tickets: () => [...store.supportTickets.values()],
				support_messages: () => [...store.supportMessages],
				audit_logs: () => [...store.auditLogs],
				business_settings: () => [store.settings]
			};
			const getter = tableMap[tableName.toLowerCase()];
			if (!getter) {
				throw new AppError('NOT_FOUND', 404, { tableName });
			}
			return getter()
				.slice(0, safeLimit)
				.map((row) => ({ ...(row as Record<string, unknown>) }));
		},

		async listUsers(page, pageSize) {
			const all = [...store.users.values()].sort(
				(a, b) => b.createdAt.getTime() - a.createdAt.getTime()
			);
			return paginate(all, page, pageSize);
		},

		async createSession(userId, tokenHash, expiresAt) {
			const now = new Date();
			const s: Session = {
				id: randomUUID(),
				userId,
				tokenHash,
				expiresAt,
				lastSeenAt: now,
				createdAt: now
			};
			store.sessions.set(s.id, s);
			return s;
		},

		async findSessionByTokenHash(tokenHash) {
			const now = new Date();
			for (const s of store.sessions.values()) {
				if (s.tokenHash === tokenHash) {
					if (s.expiresAt.getTime() <= now.getTime()) {
						store.sessions.delete(s.id);
						return null;
					}
					const user = store.users.get(s.userId);
					if (!user) return null;
					return { session: s, user };
				}
			}
			return null;
		},

		async touchSession(sessionId, lastSeenAt, expiresAt) {
			const s = store.sessions.get(sessionId);
			if (!s) return;
			s.lastSeenAt = lastSeenAt;
			s.expiresAt = expiresAt;
		},

		async deleteSessionByTokenHash(tokenHash) {
			for (const [id, s] of store.sessions.entries()) {
				if (s.tokenHash === tokenHash) store.sessions.delete(id);
			}
		},

		async deleteUserSessions(userId) {
			for (const [id, s] of store.sessions.entries()) {
				if (s.userId === userId) store.sessions.delete(id);
			}
		},

		async getSettings() {
			return { ...store.settings };
		},

		async updateSettings(patch) {
			const next = { ...store.settings };
			if (patch.hold_minutes_bank_transfer !== undefined)
				next.hold_minutes_bank_transfer = Number(patch.hold_minutes_bank_transfer);
			if (patch.online_sales_close_minutes !== undefined)
				next.online_sales_close_minutes = Number(patch.online_sales_close_minutes);
			if (patch.max_seats_per_booking !== undefined)
				next.max_seats_per_booking = Number(patch.max_seats_per_booking);
			if (patch.cancellation_cutoff_hours !== undefined)
				next.cancellation_cutoff_hours = Number(patch.cancellation_cutoff_hours);
			if (patch.refund_percent !== undefined) next.refund_percent = Number(patch.refund_percent);
			if (patch.bank_name !== undefined) next.bank_name = patch.bank_name;
			if (patch.bank_account_number !== undefined)
				next.bank_account_number = patch.bank_account_number;
			if (patch.bank_account_holder !== undefined)
				next.bank_account_holder = patch.bank_account_holder;
			if (patch.operator_name !== undefined) next.operator_name = patch.operator_name;
			if (patch.support_contact !== undefined) next.support_contact = patch.support_contact;
			store.settings = next;
			return { ...store.settings };
		},

		async listStations(onlyActive = false) {
			return [...store.stations.values()]
				.filter((s) => (!onlyActive ? true : s.isActive))
				.sort((a, b) => a.code.localeCompare(b.code));
		},

		async createStation(input) {
			const code = input.code.trim().toUpperCase();
			for (const s of store.stations.values()) {
				if (s.code === code) throw new AppError('CONFLICT', 409);
			}
			const now = new Date();
			const st: Station = {
				id: randomUUID(),
				code,
				name: input.name,
				city: input.city,
				address: input.address,
				isActive: true,
				createdAt: now,
				updatedAt: now
			};
			store.stations.set(st.id, st);
			return st;
		},

		async updateStation(id, input) {
			const st = store.stations.get(id);
			if (!st) throw new AppError('NOT_FOUND', 404);
			st.name = input.name;
			st.city = input.city;
			st.address = input.address;
			st.isActive = input.isActive;
			st.updatedAt = new Date();
			return st;
		},

		async listRoutes(onlyActive = false) {
			return [...store.routes.values()]
				.filter((r) => (!onlyActive ? true : r.isActive))
				.map((r) => ({
					...r,
					originStation: store.stations.get(r.originStationId),
					destinationStation: store.stations.get(r.destinationStationId)
				}));
		},

		async createRoute(originStationId, destinationStationId) {
			if (originStationId === destinationStationId) throw new AppError('VALIDATION_FAILED', 400);
			if (!store.stations.has(originStationId) || !store.stations.has(destinationStationId)) {
				throw new AppError('NOT_FOUND', 404);
			}
			for (const r of store.routes.values()) {
				if (r.originStationId === originStationId && r.destinationStationId === destinationStationId) {
					throw new AppError('CONFLICT', 409);
				}
			}
			const now = new Date();
			const route: RouteRecord = {
				id: randomUUID(),
				originStationId,
				destinationStationId,
				isActive: true,
				createdAt: now,
				updatedAt: now
			};
			store.routes.set(route.id, route);
			return {
				...route,
				originStation: store.stations.get(originStationId),
				destinationStation: store.stations.get(destinationStationId)
			};
		},

		async updateRoute(id, isActive) {
			const r = store.routes.get(id);
			if (!r) throw new AppError('NOT_FOUND', 404);
			r.isActive = isActive;
			r.updatedAt = new Date();
			return {
				...r,
				originStation: store.stations.get(r.originStationId),
				destinationStation: store.stations.get(r.destinationStationId)
			};
		},

		async listVehicles(onlyActive = false) {
			return [...store.vehicles.values()]
				.filter((v) => (!onlyActive ? true : v.isActive))
				.sort((a, b) => a.code.localeCompare(b.code));
		},

		async getVehicleWithSeats(vehicleId) {
			const vehicle = store.vehicles.get(vehicleId);
			if (!vehicle) return null;
			const seats = [...store.vehicleSeats.values()]
				.filter((s) => s.vehicleId === vehicleId)
				.sort((a, b) => a.rowNumber - b.rowNumber || a.columnNumber - b.columnNumber);
			let hasTrips = false;
			for (const t of store.trips.values()) {
				if (t.vehicleId === vehicleId) {
					hasTrips = true;
					break;
				}
			}
			return { vehicle, seats, hasTrips };
		},

		async createVehicleWithSeats(input, seatsSpec: GeneratedSeatSpec[]) {
			for (const v of store.vehicles.values()) {
				if (v.code.toLowerCase() === input.code.trim().toLowerCase()) {
					throw new AppError('CONFLICT', 409);
				}
			}
			const now = new Date();
			const vehicle: Vehicle = {
				id: randomUUID(),
				code: input.code.trim().toUpperCase(),
				name: input.name,
				transportMode: input.transportMode,
				layoutRows: input.layoutRows,
				layoutColumns: input.layoutColumns,
				layoutAisleAfter: input.layoutAisleAfter,
				isActive: true,
				createdAt: now,
				updatedAt: now
			};
			store.vehicles.set(vehicle.id, vehicle);
			const seats: VehicleSeat[] = [];
			for (const spec of seatsSpec) {
				const seat: VehicleSeat = {
					id: randomUUID(),
					vehicleId: vehicle.id,
					seatLabel: spec.seatLabel,
					rowNumber: spec.rowNumber,
					columnNumber: spec.columnNumber,
					seatClass: spec.seatClass,
					isActive: true,
					createdAt: now
				};
				store.vehicleSeats.set(seat.id, seat);
				seats.push(seat);
			}
			return { vehicle, seats };
		},

		async updateVehicle(id, input) {
			const v = store.vehicles.get(id);
			if (!v) throw new AppError('NOT_FOUND', 404);
			v.name = input.name;
			v.isActive = input.isActive;
			v.updatedAt = new Date();
			return v;
		},

		async toggleVehicleSeat(seatId, isActive) {
			const seat = store.vehicleSeats.get(seatId);
			if (!seat) throw new AppError('NOT_FOUND', 404);
			if (!isActive) {
				const now = new Date();
				for (const bs of store.bookingSeats.values()) {
					if (bs.vehicleSeatId === seatId && bs.status === 'active') {
						const trip = store.trips.get(bs.tripId);
						if (trip && trip.status !== 'cancelled' && trip.departureAt.getTime() > now.getTime()) {
							throw new AppError('CONFLICT', 409);
						}
					}
				}
			}
			seat.isActive = isActive;
			return seat;
		},

		async searchTrips(input) {
			const now = new Date();
			const matching = [...store.trips.values()]
				.filter((t) => {
					if (t.status !== 'scheduled') return false;
					if (t.departureAt.getTime() <= now.getTime()) return false;
					const route = store.routes.get(t.routeId);
					const vehicle = store.vehicles.get(t.vehicleId);
					if (!route || !vehicle) return false;
					if (input.originStationId && route.originStationId !== input.originStationId) return false;
					if (input.destinationStationId && route.destinationStationId !== input.destinationStationId)
						return false;
					if (input.transportMode && vehicle.transportMode !== input.transportMode) return false;
					if (input.dateStartUtc && t.departureAt.getTime() < input.dateStartUtc.getTime())
						return false;
					if (input.dateEndUtc && t.departureAt.getTime() >= input.dateEndUtc.getTime())
						return false;
					return true;
				})
				.map((t) => buildTripSummary(t, now));

			const filtered = filterAndSortTrips(matching, {
				minSeats: input.minSeats,
				seatClass: input.seatClass,
				departureWindow: input.departureWindow,
				sortBy: input.sortBy,
				timeZone: input.timeZone
			});

			return paginate(filtered, input.page, input.pageSize);
		},

		async listTripsAdmin(input) {
			const now = new Date();
			const matching = [...store.trips.values()]
				.filter((t) => (!input.status ? true : t.status === input.status))
				.sort((a, b) => b.departureAt.getTime() - a.departureAt.getTime())
				.map((t) => buildTripSummary(t, now));
			return paginate(matching, input.page, input.pageSize);
		},

		async listTodayTrips(dayStartUtc, dayEndUtc) {
			const now = new Date();
			return [...store.trips.values()]
				.filter(
					(t) =>
						t.departureAt.getTime() >= dayStartUtc.getTime() &&
						t.departureAt.getTime() < dayEndUtc.getTime()
				)
				.sort((a, b) => a.departureAt.getTime() - b.departureAt.getTime())
				.map((t) => buildTripSummary(t, now));
		},

		async getTripSummary(tripId) {
			const trip = store.trips.get(tripId);
			if (!trip) return null;
			return buildTripSummary(trip);
		},

		async getTripSeatMap(tripId) {
			const trip = store.trips.get(tripId);
			if (!trip) return null;
			const now = new Date();
			const summary = buildTripSummary(trip, now);
			const faresMap = new Map(summary.fares.map((f) => [f.seatClass, f.priceIdr]));
			const occupancyBySeat = new Map<string, { bs: BookingSeat; booking: Booking }>();
			for (const bs of store.bookingSeats.values()) {
				if (bs.tripId === tripId && bs.status === 'active') {
					const booking = store.bookings.get(bs.bookingId);
					if (booking) occupancyBySeat.set(bs.vehicleSeatId, { bs, booking });
				}
			}
			const seats: SeatMapItem[] = [...store.vehicleSeats.values()]
				.filter((s) => s.vehicleId === trip.vehicleId)
				.sort((a, b) => a.rowNumber - b.rowNumber || a.columnNumber - b.columnNumber)
				.map((seat) => {
					const occ = occupancyBySeat.get(seat.id);
					return {
						seat,
						displayState: evaluateSeatDisplayState(
							seat.isActive,
							occ
								? {
										seatStatus: occ.bs.status,
										bookingStatus: occ.booking.status,
										expiresAt: occ.booking.expiresAt
									}
								: null,
							now
						),
						priceIdr: faresMap.get(seat.seatClass) ?? 0
					};
				});
			return { trip: summary, seats };
		},

		async createTrip(input) {
			if (!store.routes.has(input.routeId) || !store.vehicles.has(input.vehicleId)) {
				throw new AppError('NOT_FOUND', 404);
			}
			if (input.arrivalAt.getTime() <= input.departureAt.getTime()) {
				throw new AppError('VALIDATION_FAILED', 400);
			}
			if (hasOverlappingTrip(input.vehicleId, input.departureAt, input.arrivalAt)) {
				throw new AppError('CONFLICT', 409);
			}
			const now = new Date();
			const trip: Trip = {
				id: randomUUID(),
				routeId: input.routeId,
				vehicleId: input.vehicleId,
				departureAt: input.departureAt,
				arrivalAt: input.arrivalAt,
				status: 'scheduled',
				cancelReason: null,
				createdAt: now,
				updatedAt: now
			};
			store.trips.set(trip.id, trip);
			store.tripFares.set(
				trip.id,
				input.fares.map((f) => ({ tripId: trip.id, seatClass: f.seatClass, priceIdr: f.priceIdr }))
			);
			return trip;
		},

		async createTripsBulk(inputs) {
			const created: Trip[] = [];
			const skippedDepartures: Date[] = [];
			for (const item of inputs) {
				if (hasOverlappingTrip(item.vehicleId, item.departureAt, item.arrivalAt)) {
					skippedDepartures.push(item.departureAt);
					continue;
				}
				const trip = await this.createTrip(item);
				created.push(trip);
			}
			return { created, skippedDepartures };
		},

		async findVehicleOverlappingTrips(vehicleId, intervals) {
			const conflicts: Date[] = [];
			for (const iv of intervals) {
				if (hasOverlappingTrip(vehicleId, iv.start, iv.end)) {
					conflicts.push(iv.start);
				}
			}
			return conflicts;
		},

		async updateTrip(tripId, input) {
			const trip = store.trips.get(tripId);
			if (!trip) throw new AppError('NOT_FOUND', 404);
			let hasBookingSeats = false;
			for (const bs of store.bookingSeats.values()) {
				if (bs.tripId === tripId) {
					hasBookingSeats = true;
					break;
				}
			}
			if (hasBookingSeats) {
				if (
					(input.routeId && input.routeId !== trip.routeId) ||
					(input.vehicleId && input.vehicleId !== trip.vehicleId) ||
					(input.departureAt && input.departureAt.getTime() !== trip.departureAt.getTime()) ||
					(input.arrivalAt && input.arrivalAt.getTime() !== trip.arrivalAt.getTime())
				) {
					throw new AppError('CONFLICT', 409);
				}
			} else {
				const nextVehicle = input.vehicleId ?? trip.vehicleId;
				const nextDep = input.departureAt ?? trip.departureAt;
				const nextArr = input.arrivalAt ?? trip.arrivalAt;
				if (nextArr.getTime() <= nextDep.getTime()) throw new AppError('VALIDATION_FAILED', 400);
				if (hasOverlappingTrip(nextVehicle, nextDep, nextArr, tripId)) {
					throw new AppError('CONFLICT', 409);
				}
				if (input.routeId) trip.routeId = input.routeId;
				trip.vehicleId = nextVehicle;
				trip.departureAt = nextDep;
				trip.arrivalAt = nextArr;
			}
			store.tripFares.set(
				trip.id,
				input.fares.map((f) => ({ tripId: trip.id, seatClass: f.seatClass, priceIdr: f.priceIdr }))
			);
			trip.updatedAt = new Date();
			return trip;
		},

		async cancelTrip(tripId, cancelReason, actorUserId) {
			const trip = store.trips.get(tripId);
			if (!trip) throw new AppError('NOT_FOUND', 404);
			const now = new Date();
			trip.status = 'cancelled';
			trip.cancelReason = cancelReason;
			trip.updatedAt = now;

			let cancelledBookings = 0;
			for (const b of store.bookings.values()) {
				if (b.tripId !== tripId || isTerminalBookingStatus(b.status)) continue;
				const wasConfirmed = b.status === 'confirmed';
				b.status = 'cancelled';
				b.cancelledAt = now;
				b.cancelledByUserId = actorUserId;
				b.cancelReason = cancelReason;
				b.expiresAt = null;
				if (wasConfirmed) {
					b.refundAmountIdr = b.totalAmountIdr;
					b.refundStatus = b.totalAmountIdr > 0 ? 'pending' : 'none';
				}
				b.updatedAt = now;
				releaseSeatsForBooking(b.id);
				cancelledBookings++;
			}
			return { cancelledBookings };
		},

		async createOnlineBooking(input: CreateOnlineBookingInput) {
			for (const existing of store.bookings.values()) {
				if (existing.idempotencyKey && existing.idempotencyKey === input.idempotencyKey) {
					return buildBookingDetail(existing);
				}
			}

			const now = new Date();
			const trip = store.trips.get(input.tripId);
			if (!trip || trip.status !== 'scheduled') throw new AppError('TRIP_NOT_BOOKABLE', 409);
			const closeCutoffMs = input.onlineSalesCloseMinutes * 60_000;
			if (now.getTime() >= trip.departureAt.getTime() - closeCutoffMs) {
				throw new AppError('TRIP_NOT_BOOKABLE', 409);
			}

			if (input.seats.length < 1 || input.seats.length > input.maxSeatsPerBooking) {
				throw new AppError('VALIDATION_FAILED', 400);
			}

			expireStaleForTrip(trip.id, now);

			const sortedSeats = [...input.seats].sort((a, b) =>
				a.vehicleSeatId.localeCompare(b.vehicleSeatId)
			);
			const seen = new Set<string>();
			const vehicleSeatsToBook: VehicleSeat[] = [];
			for (const reqSeat of sortedSeats) {
				if (seen.has(reqSeat.vehicleSeatId)) throw new AppError('VALIDATION_FAILED', 400);
				seen.add(reqSeat.vehicleSeatId);
				const vs = store.vehicleSeats.get(reqSeat.vehicleSeatId);
				if (!vs || vs.vehicleId !== trip.vehicleId || !vs.isActive) {
					throw new AppError('SEAT_UNAVAILABLE', 409);
				}
				vehicleSeatsToBook.push(vs);
			}

			const conflicts: string[] = [];
			for (const vs of vehicleSeatsToBook) {
				for (const bs of store.bookingSeats.values()) {
					if (bs.tripId === trip.id && bs.vehicleSeatId === vs.id && bs.status === 'active') {
						conflicts.push(vs.seatLabel);
						break;
					}
				}
			}
			if (conflicts.length > 0) {
				throw new AppError('SEAT_UNAVAILABLE', 409, { seats: conflicts });
			}

			const fares = store.tripFares.get(trip.id) ?? [];
			const { items, totalAmountIdr } = calculateBookingPricing(
				vehicleSeatsToBook.map((v) => ({ id: v.id, seatClass: v.seatClass })),
				fares
			);
			const priceBySeatId = new Map(items.map((i) => [i.vehicleSeatId, i.priceIdr]));

			const booking: Booking = {
				id: randomUUID(),
				bookingCode: uniqueBookingCode(),
				tripId: trip.id,
				userId: input.userId,
				createdByUserId: input.userId,
				channel: 'online',
				contactName: input.contactName,
				contactPhone: input.contactPhone,
				contactEmail: input.contactEmail,
				status: 'pending_payment',
				totalAmountIdr,
				expiresAt: new Date(now.getTime() + input.holdMinutes * 60_000),
				idempotencyKey: input.idempotencyKey,
				confirmedAt: null,
				cancelledAt: null,
				cancelledByUserId: null,
				cancelReason: null,
				refundAmountIdr: 0,
				refundStatus: 'none',
				refundedAt: null,
				refundNote: null,
				createdAt: now,
				updatedAt: now
			};
			store.bookings.set(booking.id, booking);

			for (const reqSeat of sortedSeats) {
				const bs: BookingSeat = {
					id: randomUUID(),
					bookingId: booking.id,
					tripId: trip.id,
					vehicleSeatId: reqSeat.vehicleSeatId,
					passengerName: reqSeat.passengerName,
					priceIdr: priceBySeatId.get(reqSeat.vehicleSeatId) ?? 0,
					status: 'active',
					ticketCode: null,
					checkedInAt: null,
					checkedInByUserId: null,
					createdAt: now
				};
				store.bookingSeats.set(bs.id, bs);
			}

			return buildBookingDetail(booking);
		},

		async createCounterBooking(input: CreateCounterBookingInput) {
			const now = new Date();
			const trip = store.trips.get(input.tripId);
			if (!trip || trip.status !== 'scheduled' || now.getTime() >= trip.departureAt.getTime()) {
				throw new AppError('TRIP_NOT_BOOKABLE', 409);
			}
			if (input.seats.length < 1 || input.seats.length > input.maxSeatsPerBooking) {
				throw new AppError('VALIDATION_FAILED', 400);
			}

			expireStaleForTrip(trip.id, now);

			const sortedSeats = [...input.seats].sort((a, b) =>
				a.vehicleSeatId.localeCompare(b.vehicleSeatId)
			);
			const seen = new Set<string>();
			const vehicleSeatsToBook: VehicleSeat[] = [];
			for (const reqSeat of sortedSeats) {
				if (seen.has(reqSeat.vehicleSeatId)) throw new AppError('VALIDATION_FAILED', 400);
				seen.add(reqSeat.vehicleSeatId);
				const vs = store.vehicleSeats.get(reqSeat.vehicleSeatId);
				if (!vs || vs.vehicleId !== trip.vehicleId || !vs.isActive) {
					throw new AppError('SEAT_UNAVAILABLE', 409);
				}
				vehicleSeatsToBook.push(vs);
			}

			const conflicts: string[] = [];
			for (const vs of vehicleSeatsToBook) {
				for (const bs of store.bookingSeats.values()) {
					if (bs.tripId === trip.id && bs.vehicleSeatId === vs.id && bs.status === 'active') {
						conflicts.push(vs.seatLabel);
						break;
					}
				}
			}
			if (conflicts.length > 0) {
				throw new AppError('SEAT_UNAVAILABLE', 409, { seats: conflicts });
			}

			const fares = store.tripFares.get(trip.id) ?? [];
			const { items, totalAmountIdr } = calculateBookingPricing(
				vehicleSeatsToBook.map((v) => ({ id: v.id, seatClass: v.seatClass })),
				fares
			);
			const priceBySeatId = new Map(items.map((i) => [i.vehicleSeatId, i.priceIdr]));

			const booking: Booking = {
				id: randomUUID(),
				bookingCode: uniqueBookingCode(),
				tripId: trip.id,
				userId: null,
				createdByUserId: input.staffUserId,
				channel: 'counter',
				contactName: input.contactName,
				contactPhone: input.contactPhone,
				contactEmail: input.contactEmail,
				status: 'confirmed',
				totalAmountIdr,
				expiresAt: null,
				idempotencyKey: null,
				confirmedAt: now,
				cancelledAt: null,
				cancelledByUserId: null,
				cancelReason: null,
				refundAmountIdr: 0,
				refundStatus: 'none',
				refundedAt: null,
				refundNote: null,
				createdAt: now,
				updatedAt: now
			};
			store.bookings.set(booking.id, booking);

			for (const reqSeat of sortedSeats) {
				const bs: BookingSeat = {
					id: randomUUID(),
					bookingId: booking.id,
					tripId: trip.id,
					vehicleSeatId: reqSeat.vehicleSeatId,
					passengerName: reqSeat.passengerName,
					priceIdr: priceBySeatId.get(reqSeat.vehicleSeatId) ?? 0,
					status: 'active',
					ticketCode: uniqueTicketCode(),
					checkedInAt: null,
					checkedInByUserId: null,
					createdAt: now
				};
				store.bookingSeats.set(bs.id, bs);
			}

			const payment: Payment = {
				id: randomUUID(),
				bookingId: booking.id,
				method: 'cash',
				amountIdr: totalAmountIdr,
				status: 'verified',
				proofFileName: null,
				rejectReason: null,
				verifiedByUserId: input.staffUserId,
				verifiedAt: now,
				createdAt: now
			};
			store.payments.set(payment.id, payment);

			return buildBookingDetail(booking);
		},

		async getBookingByCode(bookingCode) {
			const normalized = normalizeLookupCode(bookingCode);
			for (const b of store.bookings.values()) {
				if (b.bookingCode === normalized) return buildBookingDetail(b);
			}
			return null;
		},

		async getBookingById(bookingId) {
			const b = store.bookings.get(bookingId);
			return b ? buildBookingDetail(b) : null;
		},

		async listUserBookings(userId, status, page, pageSize) {
			const all = [...store.bookings.values()]
				.filter((b) => b.userId === userId && (!status || b.status === status))
				.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
				.map((b) => buildBookingDetail(b));
			return paginate(all, page, pageSize);
		},

		async searchBookingsStaff(input) {
			const q = input.query?.trim().toLowerCase() ?? '';
			const all = [...store.bookings.values()]
				.filter((b) => {
					if (input.status && b.status !== input.status) return false;
					if (!q) return true;
					if (b.bookingCode.toLowerCase().includes(q)) return true;
					if (b.contactPhone.toLowerCase().includes(q)) return true;
					if (b.contactName.toLowerCase().includes(q)) return true;
					for (const bs of store.bookingSeats.values()) {
						if (bs.bookingId === b.id && bs.passengerName.toLowerCase().includes(q)) return true;
					}
					return false;
				})
				.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
				.map((b) => buildBookingDetail(b));
			return paginate(all, input.page, input.pageSize);
		},

		async uploadPaymentProof(bookingId, proofFileName, ownerUserId) {
			const booking = store.bookings.get(bookingId);
			if (!booking || booking.userId !== ownerUserId) throw new AppError('NOT_FOUND', 404);
			const now = new Date();
			if (booking.status === 'pending_payment' && booking.expiresAt && booking.expiresAt <= now) {
				booking.status = 'expired';
				booking.updatedAt = now;
				releaseSeatsForBooking(booking.id);
				throw new AppError('HOLD_EXPIRED', 409);
			}
			if (!canTransitionBooking(booking.status, 'proof_uploaded')) {
				throw new AppError('BOOKING_STATE_INVALID', 409);
			}
			for (const p of store.payments.values()) {
				if (p.bookingId === booking.id && p.status === 'pending') {
					throw new AppError('CONFLICT', 409);
				}
			}
			const payment: Payment = {
				id: randomUUID(),
				bookingId: booking.id,
				method: 'bank_transfer',
				amountIdr: booking.totalAmountIdr,
				status: 'pending',
				proofFileName,
				rejectReason: null,
				verifiedByUserId: null,
				verifiedAt: null,
				createdAt: now
			};
			store.payments.set(payment.id, payment);
			booking.status = 'awaiting_verification';
			booking.expiresAt = null;
			booking.updatedAt = now;
			return payment;
		},

		async getPaymentById(paymentId) {
			const payment = store.payments.get(paymentId);
			if (!payment) return null;
			const booking = store.bookings.get(payment.bookingId);
			if (!booking) return null;
			return { payment, booking: buildBookingDetail(booking) };
		},

		async listPendingVerifications() {
			const items: VerificationQueueItem[] = [];
			for (const p of store.payments.values()) {
				if (p.status !== 'pending') continue;
				const booking = store.bookings.get(p.bookingId);
				if (!booking || booking.status !== 'awaiting_verification') continue;
				const trip = store.trips.get(booking.tripId)!;
				items.push({ payment: p, booking, trip: buildTripSummary(trip) });
			}
			return items.sort((a, b) => a.payment.createdAt.getTime() - b.payment.createdAt.getTime());
		},

		async verifyPayment(paymentId, staffUserId) {
			const payment = store.payments.get(paymentId);
			if (!payment || payment.status !== 'pending') throw new AppError('NOT_FOUND', 404);
			const booking = store.bookings.get(payment.bookingId);
			if (!booking) throw new AppError('NOT_FOUND', 404);
			if (!canTransitionBooking(booking.status, 'payment_verified')) {
				throw new AppError('BOOKING_STATE_INVALID', 409);
			}
			const now = new Date();
			payment.status = 'verified';
			payment.verifiedByUserId = staffUserId;
			payment.verifiedAt = now;

			booking.status = 'confirmed';
			booking.confirmedAt = now;
			booking.expiresAt = null;
			booking.updatedAt = now;

			for (const bs of store.bookingSeats.values()) {
				if (bs.bookingId === booking.id && bs.status === 'active' && !bs.ticketCode) {
					bs.ticketCode = uniqueTicketCode();
				}
			}
			return buildBookingDetail(booking);
		},

		async rejectPayment(paymentId, staffUserId, reason, holdMinutes) {
			const payment = store.payments.get(paymentId);
			if (!payment || payment.status !== 'pending') throw new AppError('NOT_FOUND', 404);
			const booking = store.bookings.get(payment.bookingId);
			if (!booking) throw new AppError('NOT_FOUND', 404);
			if (!canTransitionBooking(booking.status, 'payment_rejected')) {
				throw new AppError('BOOKING_STATE_INVALID', 409);
			}
			const now = new Date();
			payment.status = 'rejected';
			payment.rejectReason = reason;
			payment.verifiedByUserId = staffUserId;
			payment.verifiedAt = now;

			booking.status = 'pending_payment';
			booking.expiresAt = new Date(now.getTime() + holdMinutes * 60_000);
			booking.updatedAt = now;
			return buildBookingDetail(booking);
		},

		async cancelBookingCustomer(bookingId, ownerUserId, cutoffHours, refundPercent) {
			const booking = store.bookings.get(bookingId);
			if (!booking || booking.userId !== ownerUserId) throw new AppError('NOT_FOUND', 404);
			if (!canTransitionBooking(booking.status, 'cancel')) {
				throw new AppError('BOOKING_NOT_CANCELLABLE', 409);
			}
			const now = new Date();
			const trip = store.trips.get(booking.tripId)!;
			if (booking.status === 'confirmed') {
				if (!isWithinCustomerCancellationCutoff(now, trip.departureAt, cutoffHours)) {
					throw new AppError('BOOKING_NOT_CANCELLABLE', 409);
				}
				const ref = calculatePolicyRefund(booking.totalAmountIdr, refundPercent);
				booking.refundAmountIdr = ref.refundAmountIdr;
				booking.refundStatus = ref.refundStatus;
			}
			booking.status = 'cancelled';
			booking.expiresAt = null;
			booking.cancelledAt = now;
			booking.cancelledByUserId = ownerUserId;
			booking.cancelReason = 'Cancelled by customer';
			booking.updatedAt = now;
			releaseSeatsForBooking(booking.id);
			return buildBookingDetail(booking);
		},

		async cancelBookingStaff(bookingId, staffUserId, reason, refundChoice: RefundChoice, refundPercent) {
			const booking = store.bookings.get(bookingId);
			if (!booking) throw new AppError('NOT_FOUND', 404);
			if (!canTransitionBooking(booking.status, 'cancel')) {
				throw new AppError('BOOKING_NOT_CANCELLABLE', 409);
			}
			const now = new Date();
			const trip = store.trips.get(booking.tripId)!;
			if (booking.status === 'confirmed' && now.getTime() >= trip.departureAt.getTime()) {
				throw new AppError('BOOKING_NOT_CANCELLABLE', 409);
			}
			const ref = calculateStaffRefund(booking.status, booking.totalAmountIdr, refundChoice, refundPercent);
			booking.refundAmountIdr = ref.refundAmountIdr;
			booking.refundStatus = ref.refundStatus;
			booking.status = 'cancelled';
			booking.expiresAt = null;
			booking.cancelledAt = now;
			booking.cancelledByUserId = staffUserId;
			booking.cancelReason = reason;
			booking.updatedAt = now;
			releaseSeatsForBooking(booking.id);
			return buildBookingDetail(booking);
		},

		async markRefundPaid(bookingId, _staffUserId, refundNote) {
			const booking = store.bookings.get(bookingId);
			if (!booking) throw new AppError('NOT_FOUND', 404);
			if (booking.refundStatus !== 'pending') {
				throw new AppError('BOOKING_STATE_INVALID', 409);
			}
			const now = new Date();
			booking.refundStatus = 'refunded';
			booking.refundedAt = now;
			booking.refundNote = refundNote;
			booking.updatedAt = now;
			return buildBookingDetail(booking);
		},

		async checkInTicket(ticketCode, staffUserId): Promise<CheckInResult> {
			const normalized = normalizeLookupCode(ticketCode);
			let matched: BookingSeat | null = null;
			for (const bs of store.bookingSeats.values()) {
				if (bs.ticketCode === normalized) {
					matched = bs;
					break;
				}
			}
			if (!matched || matched.status !== 'active') {
				throw new AppError('TICKET_NOT_VALID', 404);
			}
			const booking = store.bookings.get(matched.bookingId);
			const trip = booking ? store.trips.get(booking.tripId) : null;
			if (!booking || booking.status !== 'confirmed' || !trip || trip.status !== 'scheduled') {
				throw new AppError('TICKET_NOT_VALID', 409);
			}
			if (matched.checkedInAt) {
				const checker = matched.checkedInByUserId
					? store.users.get(matched.checkedInByUserId)
					: null;
				throw new AppError('TICKET_ALREADY_CHECKED_IN', 409, {
					checkedInAt: matched.checkedInAt.toISOString(),
					checkedInBy: checker?.fullName ?? null
				});
			}
			const now = new Date();
			matched.checkedInAt = now;
			matched.checkedInByUserId = staffUserId;
			const vs = store.vehicleSeats.get(matched.vehicleSeatId)!;
			const summary = buildTripSummary(trip);
			return {
				bookingCode: booking.bookingCode,
				ticketCode: matched.ticketCode!,
				passengerName: matched.passengerName,
				seatLabel: vs.seatLabel,
				routeLabel: `${summary.originStation.code} → ${summary.destinationStation.code}`,
				departureAt: trip.departureAt,
				checkedInAt: now
			};
		},

		async getTripManifest(tripId) {
			const trip = store.trips.get(tripId);
			if (!trip) return null;
			const summary = buildTripSummary(trip);
			const rows: TripManifestRow[] = [];
			for (const bs of store.bookingSeats.values()) {
				if (bs.tripId !== tripId || bs.status !== 'active' || !bs.ticketCode) continue;
				const booking = store.bookings.get(bs.bookingId);
				if (!booking || booking.status !== 'confirmed') continue;
				const vs = store.vehicleSeats.get(bs.vehicleSeatId)!;
				rows.push({
					seatLabel: vs.seatLabel,
					seatClass: vs.seatClass,
					passengerName: bs.passengerName,
					bookingCode: booking.bookingCode,
					ticketCode: bs.ticketCode,
					checkedInAt: bs.checkedInAt
				});
			}
			rows.sort((a, b) => a.seatLabel.localeCompare(b.seatLabel));
			return { trip: summary, rows };
		},

		async expireStaleBookings() {
			const now = new Date();
			let expired = 0;
			for (const b of store.bookings.values()) {
				const trip = store.trips.get(b.tripId);
				const holdElapsed =
					b.status === 'pending_payment' && b.expiresAt !== null && b.expiresAt.getTime() <= now.getTime();
				const tripDeparted =
					(b.status === 'pending_payment' || b.status === 'awaiting_verification') &&
					trip !== undefined &&
					trip.departureAt.getTime() <= now.getTime();
				if (holdElapsed || tripDeparted) {
					b.status = 'expired';
					b.expiresAt = null;
					b.updatedAt = now;
					releaseSeatsForBooking(b.id);
					expired++;
				}
			}
			return expired;
		},

		async getSalesReport(startUtc, endUtc, timeZone): Promise<SalesReportRow[]> {
			const map = new Map<string, SalesReportRow>();
			const keyFor = (day: string, routeLabel: string) => `${day}||${routeLabel}`;

			for (const b of store.bookings.values()) {
				const trip = store.trips.get(b.tripId)!;
				const summary = buildTripSummary(trip);
				const routeLabel = `${summary.originStation.code} → ${summary.destinationStation.code}`;

				if (
					b.confirmedAt &&
					b.confirmedAt.getTime() >= startUtc.getTime() &&
					b.confirmedAt.getTime() < endUtc.getTime()
				) {
					const day = formatZonedDate(b.confirmedAt, timeZone);
					const k = keyFor(day, routeLabel);
					const row = map.get(k) ?? {
						day,
						routeLabel,
						bookingsConfirmed: 0,
						ticketsSold: 0,
						grossIdr: 0,
						refundsIdr: 0,
						netIdr: 0
					};
					row.bookingsConfirmed += 1;
					const seatCount = [...store.bookingSeats.values()].filter(
						(bs) => bs.bookingId === b.id
					).length;
					row.ticketsSold += seatCount;
					row.grossIdr += b.totalAmountIdr;
					row.netIdr = row.grossIdr - row.refundsIdr;
					map.set(k, row);
				}

				if (
					b.refundStatus === 'refunded' &&
					b.refundedAt &&
					b.refundedAt.getTime() >= startUtc.getTime() &&
					b.refundedAt.getTime() < endUtc.getTime()
				) {
					const day = formatZonedDate(b.refundedAt, timeZone);
					const k = keyFor(day, routeLabel);
					const row = map.get(k) ?? {
						day,
						routeLabel,
						bookingsConfirmed: 0,
						ticketsSold: 0,
						grossIdr: 0,
						refundsIdr: 0,
						netIdr: 0
					};
					row.refundsIdr += b.refundAmountIdr;
					row.netIdr = row.grossIdr - row.refundsIdr;
					map.set(k, row);
				}
			}

			return [...map.values()].sort(
				(a, b) => a.day.localeCompare(b.day) || a.routeLabel.localeCompare(b.routeLabel)
			);
		},

		async getOccupancyReport(startUtc, endUtc): Promise<OccupancyReportRow[]> {
			const rows: OccupancyReportRow[] = [];
			for (const trip of store.trips.values()) {
				if (
					trip.departureAt.getTime() < startUtc.getTime() ||
					trip.departureAt.getTime() >= endUtc.getTime()
				) {
					continue;
				}
				const summary = buildTripSummary(trip);
				let seatsSold = 0;
				for (const bs of store.bookingSeats.values()) {
					if (bs.tripId === trip.id && bs.status === 'active') {
						const booking = store.bookings.get(bs.bookingId);
						if (booking && booking.status === 'confirmed') seatsSold++;
					}
				}
				const occupancyPercent =
					summary.totalActiveSeats > 0
						? Math.round((seatsSold / summary.totalActiveSeats) * 1000) / 10
						: 0;
				rows.push({
					tripId: trip.id,
					departureAt: trip.departureAt,
					routeLabel: `${summary.originStation.code} → ${summary.destinationStation.code}`,
					vehicleName: summary.vehicle.name,
					activeSeats: summary.totalActiveSeats,
					seatsSold,
					occupancyPercent
				});
			}
			return rows.sort((a, b) => a.departureAt.getTime() - b.departureAt.getTime());
		},

		async writeAuditLog(input) {
			const actor = input.actorUserId ? store.users.get(input.actorUserId) : null;
			store.auditLogs.unshift({
				id: randomUUID(),
				actorUserId: input.actorUserId,
				actorEmail: actor?.email ?? null,
				action: input.action,
				entityType: input.entityType,
				entityId: input.entityId,
				metadata: input.metadata ?? {},
				createdAt: new Date()
			});
		},

		async listAuditLogs(input) {
			const filtered = store.auditLogs.filter((log) => {
				if (input.action && log.action !== input.action) return false;
				if (input.actorUserId && log.actorUserId !== input.actorUserId) return false;
				if (input.startUtc && log.createdAt.getTime() < input.startUtc.getTime()) return false;
				if (input.endUtc && log.createdAt.getTime() >= input.endUtc.getTime()) return false;
				return true;
			});
			return paginate(filtered, input.page, input.pageSize);
		},

		...createMemorySupportMethods(store)
	};
}

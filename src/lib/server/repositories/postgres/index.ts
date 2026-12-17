// Copyright (C) 2026 Transport Reservation Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { filterAndSortTrips } from '#lib/domain/trip-search.ts';
import type { Sql } from 'postgres';
import type {
	UserRole,
	BookingDetail,
	BookingStatus,
	PaginatedResult,
	RefundChoice,
	SeatClass,
	TripSummary
} from '#lib/domain/types.ts';
import { canTransitionBooking } from '#lib/domain/booking-state.ts';
import { calculateBookingPricing } from '#lib/domain/pricing.ts';
import {
	calculatePolicyRefund,
	calculateStaffRefund,
	isWithinCustomerCancellationCutoff
} from '#lib/domain/refund.ts';
import { evaluateSeatDisplayState } from '#lib/domain/seat-availability.ts';
import { generateBookingCode, generateTicketCode, normalizeLookupCode } from '#lib/domain/codes.ts';
import { formatZonedDate } from '#lib/domain/time.ts';
import { createPostgresSupportMethods } from './support.ts';
import { getDbWrite, queryReadWithFallback } from '../../db/client.ts';
import { withRetry } from '../../db/retry.ts';
import { AppError } from '../../errors.ts';
import type {
	AppRepository,
	CheckInResult,
	OccupancyReportRow,
	SalesReportRow,
	SeatMapItem,
	TripManifestRow,
	VerificationQueueItem
} from '../types.ts';
import {
	mapAuditLog,
	mapBooking,
	mapBookingSeat,
	mapPayment,
	mapRoute,
	mapSession,
	mapSettings,
	mapStation,
	mapTrip,
	mapTripFare,
	mapUser,
	mapVehicle,
	mapVehicleSeat,
	type Row
} from './mappers.ts';

const SWEEPER_LOCK_KEY = '8473625190483726';

function isPgCode(err: unknown, code: string): boolean {
	return Boolean(err && typeof err === 'object' && (err as { code?: string }).code === code);
}

function getPgConstraint(err: unknown): string {
	return err && typeof err === 'object' ? String((err as { constraint_name?: string }).constraint_name ?? '') : '';
}

export function createPostgresRepository(): AppRepository {
	async function hydrateTripSummaries(sql: Sql, tripRows: Row[]): Promise<TripSummary[]> {
		if (tripRows.length === 0) return [];
		const tripIds = tripRows.map((t) => String(t.id));
		const routeIds = [...new Set(tripRows.map((t) => String(t.route_id)))];
		const vehicleIds = [...new Set(tripRows.map((t) => String(t.vehicle_id)))];

		const [routes, vehicles, fares, vSeats, activeBooked, nowRows] = await Promise.all([
			sql<Row[]>`SELECT * FROM routes WHERE id = ANY(${routeIds}::uuid[])`,
			sql<Row[]>`SELECT * FROM vehicles WHERE id = ANY(${vehicleIds}::uuid[])`,
			sql<Row[]>`SELECT * FROM trip_fares WHERE trip_id = ANY(${tripIds}::uuid[])`,
			sql<Row[]>`SELECT * FROM vehicle_seats WHERE vehicle_id = ANY(${vehicleIds}::uuid[])`,
			sql<Row[]>`
				SELECT bs.trip_id, bs.vehicle_seat_id, bs.status AS seat_status, b.status AS booking_status, b.expires_at
				FROM booking_seats bs
				JOIN bookings b ON b.id = bs.booking_id
				WHERE bs.trip_id = ANY(${tripIds}::uuid[]) AND bs.status = 'active'
			`,
			sql<Array<{ now: Date }>>`SELECT now() AS now`
		]);

		const stationIds = [
			...new Set(routes.flatMap((r) => [String(r.origin_station_id), String(r.destination_station_id)]))
		];
		const stations = await sql<Row[]>`SELECT * FROM stations WHERE id = ANY(${stationIds}::uuid[])`;

		const stationMap = new Map(stations.map((s) => [String(s.id), mapStation(s)]));
		const routeMap = new Map(routes.map((r) => [String(r.id), mapRoute(r)]));
		const vehicleMap = new Map(vehicles.map((v) => [String(v.id), mapVehicle(v)]));
		const faresByTrip = new Map<string, ReturnType<typeof mapTripFare>[]>();
		for (const f of fares) {
			const mapped = mapTripFare(f);
			const list = faresByTrip.get(mapped.tripId) ?? [];
			list.push(mapped);
			faresByTrip.set(mapped.tripId, list);
		}
		const seatsByVehicle = new Map<string, ReturnType<typeof mapVehicleSeat>[]>();
		for (const vs of vSeats) {
			const mapped = mapVehicleSeat(vs);
			const list = seatsByVehicle.get(mapped.vehicleId) ?? [];
			list.push(mapped);
			seatsByVehicle.set(mapped.vehicleId, list);
		}
		const occByTripSeat = new Map<string, Row>();
		for (const occ of activeBooked) {
			occByTripSeat.set(`${occ.trip_id}:${occ.vehicle_seat_id}`, occ);
		}
		const now = new Date(nowRows[0].now);

		return tripRows.map((tr) => {
			const trip = mapTrip(tr);
			const route = routeMap.get(trip.routeId)!;
			const originStation = stationMap.get(route.originStationId)!;
			const destinationStation = stationMap.get(route.destinationStationId)!;
			const vehicle = vehicleMap.get(trip.vehicleId)!;
			const tripFares = faresByTrip.get(trip.id) ?? [];
			const seats = seatsByVehicle.get(vehicle.id) ?? [];

			const availableByClass: Record<SeatClass, number> = { economy: 0, business: 0, executive: 0 };
			let totalActiveSeats = 0;

			for (const seat of seats) {
				if (seat.isActive) totalActiveSeats++;
				const occ = occByTripSeat.get(`${trip.id}:${seat.id}`);
				const state = evaluateSeatDisplayState(
					seat.isActive,
					occ
						? {
								seatStatus: occ.seat_status,
								bookingStatus: occ.booking_status,
								expiresAt: occ.expires_at ? new Date(occ.expires_at) : null
							}
						: null,
					now
				);
				if (state === 'available') availableByClass[seat.seatClass]++;
			}

			return {
				...trip,
				originStation,
				destinationStation,
				vehicle,
				fares: tripFares,
				minPriceIdr: tripFares.length > 0 ? Math.min(...tripFares.map((f) => f.priceIdr)) : 0,
				availableByClass,
				totalActiveSeats
			};
		});
	}

	async function hydrateBookingDetails(sql: Sql, bookingRows: Row[]): Promise<BookingDetail[]> {
		if (bookingRows.length === 0) return [];
		const bookingIds = bookingRows.map((b) => String(b.id));
		const tripIds = [...new Set(bookingRows.map((b) => String(b.trip_id)))];

		const [tripRows, seatRows, paymentRows] = await Promise.all([
			sql<Row[]>`SELECT * FROM trips WHERE id = ANY(${tripIds}::uuid[])`,
			sql<Row[]>`
				SELECT bs.*, vs.seat_label, vs.seat_class
				FROM booking_seats bs
				JOIN vehicle_seats vs ON vs.id = bs.vehicle_seat_id
				WHERE bs.booking_id = ANY(${bookingIds}::uuid[])
				ORDER BY vs.row_number ASC, vs.column_number ASC
			`,
			sql<Row[]>`
				SELECT * FROM payments
				WHERE booking_id = ANY(${bookingIds}::uuid[])
				ORDER BY created_at DESC
			`
		]);

		const summaries = await hydrateTripSummaries(sql, tripRows);
		const tripMap = new Map(summaries.map((t) => [t.id, t]));
		const seatsByBooking = new Map<string, ReturnType<typeof mapBookingSeat>[]>();
		for (const sr of seatRows) {
			const m = mapBookingSeat(sr);
			const list = seatsByBooking.get(m.bookingId) ?? [];
			list.push(m);
			seatsByBooking.set(m.bookingId, list);
		}
		const paymentsByBooking = new Map<string, ReturnType<typeof mapPayment>[]>();
		for (const pr of paymentRows) {
			const m = mapPayment(pr);
			const list = paymentsByBooking.get(m.bookingId) ?? [];
			list.push(m);
			paymentsByBooking.set(m.bookingId, list);
		}

		return bookingRows.map((br) => {
			const b = mapBooking(br);
			return {
				...b,
				trip: tripMap.get(b.tripId)!,
				seats: seatsByBooking.get(b.id) ?? [],
				payments: paymentsByBooking.get(b.id) ?? []
			};
		});
	}

	async function queryConflictingSeatLabels(
		sql: Sql,
		tripId: string,
		seatIds: string[]
	): Promise<string[]> {
		const rows = await sql<Array<{ seat_label: string }>>`
			SELECT vs.seat_label
			FROM vehicle_seats vs
			LEFT JOIN booking_seats bs
				ON bs.vehicle_seat_id = vs.id AND bs.trip_id = ${tripId}::uuid AND bs.status = 'active'
			WHERE vs.id = ANY(${seatIds}::uuid[])
				AND (vs.is_active = false OR bs.id IS NOT NULL)
			ORDER BY vs.row_number ASC, vs.column_number ASC
		`;
		return rows.map((r) => r.seat_label);
	}

	async function generateUniqueTicketCodeTx(tx: Sql): Promise<string> {
		for (let i = 0; i < 5; i++) {
			const candidate = generateTicketCode();
			const existing = await tx<Array<{ id: string }>>`
				SELECT id::text AS id FROM booking_seats WHERE ticket_code = ${candidate} LIMIT 1
			`;
			if (existing.length === 0) return candidate;
		}
		throw new AppError('CONFLICT', 409);
	}

	return {
		async findUserById(id) {
			const rw = getDbWrite();
			const rows = await withRetry(() => rw<Row[]>`SELECT * FROM users WHERE id = ${id}::uuid LIMIT 1`);
			return rows[0] ? mapUser(rows[0]) : null;
		},

		async findUserByEmail(email) {
			const rw = getDbWrite();
			const lower = email.trim().toLowerCase();
			const rows = await withRetry(
				() => rw<Row[]>`SELECT * FROM users WHERE lower(email) = ${lower} LIMIT 1`
			);
			return rows[0] ? mapUser(rows[0]) : null;
		},

		async createUser(input) {
			const rw = getDbWrite();
			try {
				const [row] = await rw<Row[]>`
					INSERT INTO users (email, full_name, phone, password_hash, role, is_active, must_change_password)
					VALUES (${input.email.trim().toLowerCase()}, ${input.fullName}, ${input.phone}, ${input.passwordHash}, ${input.role}, true, ${input.mustChangePassword})
					RETURNING *
				`;
				return mapUser(row);
			} catch (err) {
				if (isPgCode(err, '23505')) throw new AppError('EMAIL_TAKEN', 409);
				throw err;
			}
		},

		async updateUserLoginFailure(userId, failedCount, lockedUntil) {
			const rw = getDbWrite();
			await rw`
				UPDATE users
				SET failed_login_count = ${failedCount}, locked_until = ${lockedUntil}, updated_at = now()
				WHERE id = ${userId}::uuid
			`;
		},

		async resetUserLoginFailure(userId) {
			const rw = getDbWrite();
			await rw`
				UPDATE users
				SET failed_login_count = 0, locked_until = NULL, updated_at = now()
				WHERE id = ${userId}::uuid
			`;
		},

		async updateUserPassword(userId, passwordHash, mustChangePassword) {
			const rw = getDbWrite();
			const rows = await rw<Row[]>`
				UPDATE users
				SET password_hash = ${passwordHash}, must_change_password = ${mustChangePassword}, updated_at = now()
				WHERE id = ${userId}::uuid
				RETURNING id
			`;
			if (rows.length === 0) throw new AppError('NOT_FOUND', 404);
		},

		async updateUserProfile(userId, fullName, phone) {
			const rw = getDbWrite();
			const [row] = await rw<Row[]>`
				UPDATE users SET full_name = ${fullName}, phone = ${phone}, updated_at = now()
				WHERE id = ${userId}::uuid
				RETURNING *
			`;
			if (!row) throw new AppError('NOT_FOUND', 404);
			return mapUser(row);
		},

		async updateUserAdmin(userId, patch) {
			const rw = getDbWrite();
			const current = await this.findUserById(userId);
			if (!current) throw new AppError('NOT_FOUND', 404);
			const [row] = await rw<Row[]>`
				UPDATE users
				SET full_name = ${patch.fullName ?? current.fullName},
					phone = ${patch.phone ?? current.phone},
					role = ${patch.role ?? current.role},
					is_active = ${patch.isActive ?? current.isActive},
					updated_at = now()
				WHERE id = ${userId}::uuid
				RETURNING *
			`;
			return mapUser(row);
		},

		async countActiveAdmins() {
			const rw = getDbWrite();
			const [row] = await withRetry(
				() => rw<Array<{ count: string }>>`SELECT count(*)::text AS count FROM users WHERE role = 'admin' AND is_active = true`
			);
			return Number(row.count);
		},

		async countActiveSuperAdmins() {
			const rw = getDbWrite();
			const [row] = await withRetry(
				() => rw<Array<{ count: string }>>`SELECT count(*)::text AS count FROM users WHERE role = 'super_admin' AND is_active = true`
			);
			return Number(row.count);
		},

		async listActiveSessions(limit = 100) {
			const safeLimit = Math.max(1, Math.min(limit, 500));
			return queryReadWithFallback(async (sql) => {
				const rows = await sql<Row[]>`
					SELECT s.id, s.user_id, s.created_at, s.last_seen_at, s.expires_at,
					       u.email AS user_email, u.full_name AS user_full_name, u.role AS user_role
					FROM sessions s
					JOIN users u ON u.id = s.user_id
					WHERE s.expires_at > now()
					ORDER BY s.last_seen_at DESC
					LIMIT ${safeLimit}
				`;
				return rows.map((r) => ({
					id: String(r.id),
					userId: String(r.user_id),
					userEmail: String(r.user_email),
					userFullName: String(r.user_full_name),
					userRole: String(r.user_role) as UserRole,
					createdAt: new Date(String(r.created_at)),
					lastSeenAt: new Date(String(r.last_seen_at)),
					expiresAt: new Date(String(r.expires_at))
				}));
			});
		},

		async deleteSessionById(sessionId) {
			const rw = getDbWrite();
			const rows = await rw<Array<{ id: string }>>`
				DELETE FROM sessions WHERE id = ${sessionId}::uuid RETURNING id
			`;
			return rows.length > 0;
		},

		async getTableStats() {
			return queryReadWithFallback(async (sql) => {
				const rows = await sql<Row[]>`
					SELECT relname AS table_name,
					       n_live_tup::bigint AS row_count,
					       pg_total_relation_size(relid)::bigint AS total_bytes
					FROM pg_stat_user_tables
					ORDER BY pg_total_relation_size(relid) DESC
				`;
				return rows.map((r) => ({
					tableName: String(r.table_name),
					rowCount: Number(r.row_count ?? 0),
					totalBytes: r.total_bytes != null ? Number(r.total_bytes) : null
				}));
			});
		},

		async listUsers(page, pageSize) {
			return queryReadWithFallback(async (sql) => {
				const [{ count }] = await sql<Array<{ count: string }>>`SELECT count(*)::text AS count FROM users`;
				const total = Number(count);
				const totalPages = Math.max(1, Math.ceil(total / pageSize));
				const safePage = Math.max(1, Math.min(page, totalPages));
				const rows = await sql<Row[]>`
					SELECT * FROM users ORDER BY created_at DESC LIMIT ${pageSize} OFFSET ${(safePage - 1) * pageSize}
				`;
				return { items: rows.map(mapUser), page: safePage, pageSize, total, totalPages };
			});
		},

		async createSession(userId, tokenHash, expiresAt) {
			const rw = getDbWrite();
			const [row] = await rw<Row[]>`
				INSERT INTO sessions (user_id, token_hash, expires_at)
				VALUES (${userId}::uuid, ${tokenHash}, ${expiresAt})
				RETURNING *
			`;
			return mapSession(row);
		},

		async findSessionByTokenHash(tokenHash) {
			const rw = getDbWrite();
			const rows = await withRetry(
				() => rw<Row[]>`
					SELECT s.id AS s_id, s.user_id AS s_user_id, s.token_hash AS s_token_hash,
						s.expires_at AS s_expires_at, s.last_seen_at AS s_last_seen_at, s.created_at AS s_created_at,
						u.*
					FROM sessions s
					JOIN users u ON u.id = s.user_id
					WHERE s.token_hash = ${tokenHash} AND s.expires_at > now()
					LIMIT 1
				`
			);
			if (!rows[0]) return null;
			const r = rows[0];
			return {
				session: {
					id: String(r.s_id),
					userId: String(r.s_user_id),
					tokenHash: String(r.s_token_hash),
					expiresAt: new Date(r.s_expires_at),
					lastSeenAt: new Date(r.s_last_seen_at),
					createdAt: new Date(r.s_created_at)
				},
				user: mapUser(r)
			};
		},

		async touchSession(sessionId, lastSeenAt, expiresAt) {
			const rw = getDbWrite();
			await rw`UPDATE sessions SET last_seen_at = ${lastSeenAt}, expires_at = ${expiresAt} WHERE id = ${sessionId}::uuid`;
		},

		async deleteSessionByTokenHash(tokenHash) {
			const rw = getDbWrite();
			await rw`DELETE FROM sessions WHERE token_hash = ${tokenHash}`;
		},

		async deleteUserSessions(userId) {
			const rw = getDbWrite();
			await rw`DELETE FROM sessions WHERE user_id = ${userId}::uuid`;
		},

		async getSettings() {
			const rw = getDbWrite();
			const rows = await withRetry(
				() => rw<Array<{ key: string; value: string }>>`SELECT key, value FROM settings`
			);
			return mapSettings(rows);
		},

		async updateSettings(patch, actorUserId) {
			const rw = getDbWrite();
			await rw.begin(async (tx) => {
				for (const [key, value] of Object.entries(patch)) {
					if (value === undefined) continue;
					await tx`
						INSERT INTO settings (key, value, updated_by_user_id, updated_at)
						VALUES (${key}, ${String(value)}, ${actorUserId}::uuid, now())
						ON CONFLICT (key) DO UPDATE
						SET value = EXCLUDED.value, updated_by_user_id = EXCLUDED.updated_by_user_id, updated_at = now()
					`;
				}
			});
			return this.getSettings();
		},

		async listStations(onlyActive = false) {
			return queryReadWithFallback(async (sql) => {
				const rows = onlyActive
					? await sql<Row[]>`SELECT * FROM stations WHERE is_active = true ORDER BY code ASC`
					: await sql<Row[]>`SELECT * FROM stations ORDER BY code ASC`;
				return rows.map(mapStation);
			});
		},

		async createStation(input) {
			const rw = getDbWrite();
			try {
				const [row] = await rw<Row[]>`
					INSERT INTO stations (code, name, city, address)
					VALUES (${input.code.trim().toUpperCase()}, ${input.name}, ${input.city}, ${input.address})
					RETURNING *
				`;
				return mapStation(row);
			} catch (err) {
				if (isPgCode(err, '23505')) throw new AppError('CONFLICT', 409);
				throw err;
			}
		},

		async updateStation(id, input) {
			const rw = getDbWrite();
			const [row] = await rw<Row[]>`
				UPDATE stations
				SET name = ${input.name}, city = ${input.city}, address = ${input.address}, is_active = ${input.isActive}, updated_at = now()
				WHERE id = ${id}::uuid
				RETURNING *
			`;
			if (!row) throw new AppError('NOT_FOUND', 404);
			return mapStation(row);
		},

		async listRoutes(onlyActive = false) {
			return queryReadWithFallback(async (sql) => {
				const routes = onlyActive
					? await sql<Row[]>`SELECT * FROM routes WHERE is_active = true ORDER BY created_at DESC`
					: await sql<Row[]>`SELECT * FROM routes ORDER BY created_at DESC`;
				const stations = await sql<Row[]>`SELECT * FROM stations`;
				const sMap = new Map(stations.map((s) => [String(s.id), mapStation(s)]));
				return routes.map((r) => {
					const m = mapRoute(r);
					return {
						...m,
						originStation: sMap.get(m.originStationId),
						destinationStation: sMap.get(m.destinationStationId)
					};
				});
			});
		},

		async createRoute(originStationId, destinationStationId) {
			const rw = getDbWrite();
			try {
				const [row] = await rw<Row[]>`
					INSERT INTO routes (origin_station_id, destination_station_id)
					VALUES (${originStationId}::uuid, ${destinationStationId}::uuid)
					RETURNING *
				`;
				return mapRoute(row);
			} catch (err) {
				if (isPgCode(err, '23505')) throw new AppError('CONFLICT', 409);
				if (isPgCode(err, '23514')) throw new AppError('VALIDATION_FAILED', 400);
				if (isPgCode(err, '23503')) throw new AppError('NOT_FOUND', 404);
				throw err;
			}
		},

		async updateRoute(id, isActive) {
			const rw = getDbWrite();
			const [row] = await rw<Row[]>`
				UPDATE routes SET is_active = ${isActive}, updated_at = now() WHERE id = ${id}::uuid RETURNING *
			`;
			if (!row) throw new AppError('NOT_FOUND', 404);
			return mapRoute(row);
		},

		async listVehicles(onlyActive = false) {
			return queryReadWithFallback(async (sql) => {
				const rows = onlyActive
					? await sql<Row[]>`SELECT * FROM vehicles WHERE is_active = true ORDER BY code ASC`
					: await sql<Row[]>`SELECT * FROM vehicles ORDER BY code ASC`;
				return rows.map(mapVehicle);
			});
		},

		async getVehicleWithSeats(vehicleId) {
			return queryReadWithFallback(async (sql) => {
				const [vRow] = await sql<Row[]>`SELECT * FROM vehicles WHERE id = ${vehicleId}::uuid LIMIT 1`;
				if (!vRow) return null;
				const [seatRows, tripCountRows] = await Promise.all([
					sql<Row[]>`SELECT * FROM vehicle_seats WHERE vehicle_id = ${vehicleId}::uuid ORDER BY row_number ASC, column_number ASC`,
					sql<Array<{ count: string }>>`SELECT count(*)::text AS count FROM trips WHERE vehicle_id = ${vehicleId}::uuid`
				]);
				return {
					vehicle: mapVehicle(vRow),
					seats: seatRows.map(mapVehicleSeat),
					hasTrips: Number(tripCountRows[0].count) > 0
				};
			});
		},

		async createVehicleWithSeats(input, seatsSpec) {
			const rw = getDbWrite();
			try {
				return await rw.begin(async (tx) => {
					const [vRow] = await tx<Row[]>`
						INSERT INTO vehicles (code, name, transport_mode, layout_rows, layout_columns, layout_aisle_after)
						VALUES (${input.code.trim().toUpperCase()}, ${input.name}, ${input.transportMode}, ${input.layoutRows}, ${input.layoutColumns}, ${input.layoutAisleAfter})
						RETURNING *
					`;
					const vehicle = mapVehicle(vRow);
					const seats = [];
					for (const spec of seatsSpec) {
						const [sRow] = await tx<Row[]>`
							INSERT INTO vehicle_seats (vehicle_id, seat_label, row_number, column_number, seat_class)
							VALUES (${vehicle.id}::uuid, ${spec.seatLabel}, ${spec.rowNumber}, ${spec.columnNumber}, ${spec.seatClass})
							RETURNING *
						`;
						seats.push(mapVehicleSeat(sRow));
					}
					return { vehicle, seats };
				});
			} catch (err) {
				if (isPgCode(err, '23505')) throw new AppError('CONFLICT', 409);
				throw err;
			}
		},

		async updateVehicle(id, input) {
			const rw = getDbWrite();
			const [row] = await rw<Row[]>`
				UPDATE vehicles SET name = ${input.name}, is_active = ${input.isActive}, updated_at = now()
				WHERE id = ${id}::uuid RETURNING *
			`;
			if (!row) throw new AppError('NOT_FOUND', 404);
			return mapVehicle(row);
		},

		async toggleVehicleSeat(seatId, isActive) {
			const rw = getDbWrite();
			return rw.begin(async (tx) => {
				if (!isActive) {
					const blocking = await tx<Array<{ id: string }>>`
						SELECT bs.id::text AS id
						FROM booking_seats bs
						JOIN trips t ON t.id = bs.trip_id
						WHERE bs.vehicle_seat_id = ${seatId}::uuid
							AND bs.status = 'active'
							AND t.status <> 'cancelled'
							AND t.departure_at > now()
						LIMIT 1
					`;
					if (blocking.length > 0) throw new AppError('CONFLICT', 409);
				}
				const [row] = await tx<Row[]>`
					UPDATE vehicle_seats SET is_active = ${isActive} WHERE id = ${seatId}::uuid RETURNING *
				`;
				if (!row) throw new AppError('NOT_FOUND', 404);
				return mapVehicleSeat(row);
			});
		},

		async searchTrips(input) {
			return queryReadWithFallback(async (sql) => {
				const rows = await sql<Row[]>`
					SELECT t.*
					FROM trips t
					JOIN routes r ON r.id = t.route_id
					JOIN vehicles v ON v.id = t.vehicle_id
					WHERE t.status = 'scheduled'
						AND t.departure_at > now()
						${input.originStationId ? sql`AND r.origin_station_id = ${input.originStationId}::uuid` : sql``}
						${input.destinationStationId ? sql`AND r.destination_station_id = ${input.destinationStationId}::uuid` : sql``}
						${input.transportMode ? sql`AND v.transport_mode = ${input.transportMode}` : sql``}
						${input.dateStartUtc ? sql`AND t.departure_at >= ${input.dateStartUtc}` : sql``}
						${input.dateEndUtc ? sql`AND t.departure_at < ${input.dateEndUtc}` : sql``}
					ORDER BY t.departure_at ASC
				`;
				const hydrated = await hydrateTripSummaries(sql, rows);
				const filtered = filterAndSortTrips(hydrated, {
					minSeats: input.minSeats,
					seatClass: input.seatClass,
					departureWindow: input.departureWindow,
					sortBy: input.sortBy,
					timeZone: input.timeZone
				});
				const total = filtered.length;
				const totalPages = Math.max(1, Math.ceil(total / input.pageSize));
				const safePage = Math.max(1, Math.min(input.page, totalPages));
				const items = filtered.slice((safePage - 1) * input.pageSize, safePage * input.pageSize);
				return { items, page: safePage, pageSize: input.pageSize, total, totalPages };
			});
		},

		async listTripsAdmin(input) {
			return queryReadWithFallback(async (sql) => {
				const rows = input.status
					? await sql<Row[]>`SELECT * FROM trips WHERE status = ${input.status} ORDER BY departure_at DESC`
					: await sql<Row[]>`SELECT * FROM trips ORDER BY departure_at DESC`;
				const total = rows.length;
				const totalPages = Math.max(1, Math.ceil(total / input.pageSize));
				const safePage = Math.max(1, Math.min(input.page, totalPages));
				const slice = rows.slice((safePage - 1) * input.pageSize, safePage * input.pageSize);
				const items = await hydrateTripSummaries(sql, slice);
				return { items, page: safePage, pageSize: input.pageSize, total, totalPages };
			});
		},

		async listTodayTrips(dayStartUtc, dayEndUtc) {
			return queryReadWithFallback(async (sql) => {
				const rows = await sql<Row[]>`
					SELECT * FROM trips
					WHERE departure_at >= ${dayStartUtc} AND departure_at < ${dayEndUtc}
					ORDER BY departure_at ASC
				`;
				return hydrateTripSummaries(sql, rows);
			});
		},

		async getTripSummary(tripId) {
			const rw = getDbWrite();
			const rows = await withRetry(() => rw<Row[]>`SELECT * FROM trips WHERE id = ${tripId}::uuid LIMIT 1`);
			if (!rows[0]) return null;
			const [summary] = await hydrateTripSummaries(rw, rows);
			return summary;
		},

		async getTripSeatMap(tripId) {
			// MUST use dbWrite per Section 4.9
			const rw = getDbWrite();
			const rows = await withRetry(() => rw<Row[]>`SELECT * FROM trips WHERE id = ${tripId}::uuid LIMIT 1`);
			if (!rows[0]) return null;
			const [trip] = await hydrateTripSummaries(rw, rows);
			const [vSeats, activeOcc, nowRows] = await Promise.all([
				rw<Row[]>`SELECT * FROM vehicle_seats WHERE vehicle_id = ${trip.vehicleId}::uuid ORDER BY row_number ASC, column_number ASC`,
				rw<Row[]>`
					SELECT bs.vehicle_seat_id, bs.status AS seat_status, b.status AS booking_status, b.expires_at
					FROM booking_seats bs
					JOIN bookings b ON b.id = bs.booking_id
					WHERE bs.trip_id = ${tripId}::uuid AND bs.status = 'active'
				`,
				rw<Array<{ now: Date }>>`SELECT now() AS now`
			]);
			const now = new Date(nowRows[0].now);
			const fareMap = new Map(trip.fares.map((f) => [f.seatClass, f.priceIdr]));
			const occMap = new Map(activeOcc.map((o) => [String(o.vehicle_seat_id), o]));

			const seats: SeatMapItem[] = vSeats.map((vsRow) => {
				const seat = mapVehicleSeat(vsRow);
				const occ = occMap.get(seat.id);
				return {
					seat,
					displayState: evaluateSeatDisplayState(
						seat.isActive,
						occ
							? {
									seatStatus: occ.seat_status,
									bookingStatus: occ.booking_status,
									expiresAt: occ.expires_at ? new Date(occ.expires_at) : null
								}
							: null,
						now
					),
					priceIdr: fareMap.get(seat.seatClass) ?? 0
				};
			});

			return { trip, seats };
		},

		async createTrip(input) {
			const rw = getDbWrite();
			return rw.begin(async (tx) => {
				await tx`SELECT id FROM vehicles WHERE id = ${input.vehicleId}::uuid FOR UPDATE`;
				const overlap = await tx<Array<{ id: string }>>`
					SELECT id::text AS id FROM trips
					WHERE vehicle_id = ${input.vehicleId}::uuid
						AND status <> 'cancelled'
						AND departure_at < ${input.arrivalAt}
						AND arrival_at > ${input.departureAt}
					LIMIT 1
				`;
				if (overlap.length > 0) throw new AppError('CONFLICT', 409);

				const [tRow] = await tx<Row[]>`
					INSERT INTO trips (route_id, vehicle_id, departure_at, arrival_at)
					VALUES (${input.routeId}::uuid, ${input.vehicleId}::uuid, ${input.departureAt}, ${input.arrivalAt})
					RETURNING *
				`;
				const trip = mapTrip(tRow);
				for (const f of input.fares) {
					await tx`
						INSERT INTO trip_fares (trip_id, seat_class, price_idr)
						VALUES (${trip.id}::uuid, ${f.seatClass}, ${f.priceIdr})
					`;
				}
				return trip;
			});
		},

		async createTripsBulk(inputs) {
			if (inputs.length === 0) return { created: [], skippedDepartures: [] };
			const rw = getDbWrite();
			return rw.begin(async (tx) => {
				const vehicleId = inputs[0].vehicleId;
				await tx`SELECT id FROM vehicles WHERE id = ${vehicleId}::uuid FOR UPDATE`;
				const created = [];
				const skippedDepartures: Date[] = [];

				for (const item of inputs) {
					const overlap = await tx<Array<{ id: string }>>`
						SELECT id::text AS id FROM trips
						WHERE vehicle_id = ${item.vehicleId}::uuid
							AND status <> 'cancelled'
							AND departure_at < ${item.arrivalAt}
							AND arrival_at > ${item.departureAt}
						LIMIT 1
					`;
					if (overlap.length > 0) {
						skippedDepartures.push(item.departureAt);
						continue;
					}
					const [tRow] = await tx<Row[]>`
						INSERT INTO trips (route_id, vehicle_id, departure_at, arrival_at)
						VALUES (${item.routeId}::uuid, ${item.vehicleId}::uuid, ${item.departureAt}, ${item.arrivalAt})
						RETURNING *
					`;
					const trip = mapTrip(tRow);
					for (const f of item.fares) {
						await tx`
							INSERT INTO trip_fares (trip_id, seat_class, price_idr)
							VALUES (${trip.id}::uuid, ${f.seatClass}, ${f.priceIdr})
						`;
					}
					created.push(trip);
				}
				return { created, skippedDepartures };
			});
		},

		async findVehicleOverlappingTrips(vehicleId, intervals) {
			const rw = getDbWrite();
			const conflicts: Date[] = [];
			for (const iv of intervals) {
				const rows = await rw<Array<{ id: string }>>`
					SELECT id::text AS id FROM trips
					WHERE vehicle_id = ${vehicleId}::uuid
						AND status <> 'cancelled'
						AND departure_at < ${iv.end}
						AND arrival_at > ${iv.start}
					LIMIT 1
				`;
				if (rows.length > 0) conflicts.push(iv.start);
			}
			return conflicts;
		},

		async updateTrip(tripId, input) {
			const rw = getDbWrite();
			return rw.begin(async (tx) => {
				const [tRow] = await tx<Row[]>`SELECT * FROM trips WHERE id = ${tripId}::uuid FOR UPDATE`;
				if (!tRow) throw new AppError('NOT_FOUND', 404);
				const trip = mapTrip(tRow);

				const [{ count }] = await tx<Array<{ count: string }>>`
					SELECT count(*)::text AS count FROM booking_seats WHERE trip_id = ${tripId}::uuid
				`;
				const hasSeats = Number(count) > 0;

				if (hasSeats) {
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
					await tx`SELECT id FROM vehicles WHERE id = ${nextVehicle}::uuid FOR UPDATE`;
					const overlap = await tx<Array<{ id: string }>>`
						SELECT id::text AS id FROM trips
						WHERE vehicle_id = ${nextVehicle}::uuid AND id <> ${tripId}::uuid
							AND status <> 'cancelled'
							AND departure_at < ${nextArr} AND arrival_at > ${nextDep}
						LIMIT 1
					`;
					if (overlap.length > 0) throw new AppError('CONFLICT', 409);
					await tx`
						UPDATE trips
						SET route_id = ${input.routeId ?? trip.routeId}::uuid,
							vehicle_id = ${nextVehicle}::uuid,
							departure_at = ${nextDep},
							arrival_at = ${nextArr},
							updated_at = now()
						WHERE id = ${tripId}::uuid
					`;
				}

				for (const f of input.fares) {
					await tx`
						INSERT INTO trip_fares (trip_id, seat_class, price_idr)
						VALUES (${tripId}::uuid, ${f.seatClass}, ${f.priceIdr})
						ON CONFLICT (trip_id, seat_class) DO UPDATE SET price_idr = EXCLUDED.price_idr
					`;
				}
				const [updated] = await tx<Row[]>`SELECT * FROM trips WHERE id = ${tripId}::uuid`;
				return mapTrip(updated);
			});
		},

		async cancelTrip(tripId, cancelReason, actorUserId) {
			const rw = getDbWrite();
			return rw.begin(async (tx) => {
				const [tRow] = await tx<Row[]>`
					UPDATE trips SET status = 'cancelled', cancel_reason = ${cancelReason}, updated_at = now()
					WHERE id = ${tripId}::uuid
					RETURNING id
				`;
				if (!tRow) throw new AppError('NOT_FOUND', 404);

				const cancelled = await tx<Array<{ id: string }>>`
					UPDATE bookings
					SET status = 'cancelled',
						expires_at = NULL,
						cancelled_at = now(),
						cancelled_by_user_id = ${actorUserId}::uuid,
						cancel_reason = ${cancelReason},
						refund_amount_idr = CASE WHEN status = 'confirmed' THEN total_amount_idr ELSE refund_amount_idr END,
						refund_status = CASE WHEN status = 'confirmed' AND total_amount_idr > 0 THEN 'pending' ELSE refund_status END,
						updated_at = now()
					WHERE trip_id = ${tripId}::uuid
						AND status NOT IN ('cancelled', 'expired')
					RETURNING id::text AS id
				`;

				if (cancelled.length > 0) {
					const ids = cancelled.map((c) => c.id);
					await tx`UPDATE booking_seats SET status = 'released' WHERE booking_id = ANY(${ids}::uuid[])`;
				}

				return { cancelledBookings: cancelled.length };
			});
		},

		async createOnlineBooking(input) {
			const rw = getDbWrite();
			if (input.seats.length < 1 || input.seats.length > input.maxSeatsPerBooking) {
				throw new AppError('VALIDATION_FAILED', 400);
			}
			const sortedSeats = [...input.seats].sort((a, b) =>
				a.vehicleSeatId.localeCompare(b.vehicleSeatId)
			);
			const uniqueSeatIds = [...new Set(sortedSeats.map((s) => s.vehicleSeatId))];
			if (uniqueSeatIds.length !== sortedSeats.length) {
				throw new AppError('VALIDATION_FAILED', 400);
			}

			// Protected by idempotency_key -> safe to wrap with withRetry()
			const bookingId = await withRetry(async () => {
				try {
					return await rw.begin(async (tx) => {
						// Check existing idempotency key first
						const existingByKey = await tx<Array<{ id: string }>>`
							SELECT id::text AS id FROM bookings WHERE idempotency_key = ${input.idempotencyKey} LIMIT 1
						`;
						if (existingByKey[0]) return existingByKey[0].id;

						// 1. Validate trip and online sales cutoff against DB clock now()
						const [tripRow] = await tx<Row[]>`
							SELECT t.*, (now() < t.departure_at - (${input.onlineSalesCloseMinutes} * interval '1 minute')) AS bookable
							FROM trips t
							WHERE t.id = ${input.tripId}::uuid
							LIMIT 1
						`;
						if (!tripRow || tripRow.status !== 'scheduled' || !tripRow.bookable) {
							throw new AppError('TRIP_NOT_BOOKABLE', 409);
						}

						// 2. Release stale holds for this trip
						const expiredRows = await tx<Array<{ id: string }>>`
							UPDATE bookings
							SET status = 'expired', expires_at = NULL, updated_at = now()
							WHERE trip_id = ${input.tripId}::uuid
								AND status = 'pending_payment'
								AND expires_at <= now()
							RETURNING id::text AS id
						`;
						if (expiredRows.length > 0) {
							const expiredIds = expiredRows.map((r) => r.id);
							await tx`UPDATE booking_seats SET status = 'released' WHERE booking_id = ANY(${expiredIds}::uuid[])`;
						}

						// 3. Load seats & fares server-side
						const [seatRows, fareRows] = await Promise.all([
							tx<Row[]>`
								SELECT id, seat_class, seat_label
								FROM vehicle_seats
								WHERE vehicle_id = ${tripRow.vehicle_id}::uuid
									AND id = ANY(${uniqueSeatIds}::uuid[])
									AND is_active = true
								ORDER BY id ASC
							`,
							tx<Row[]>`SELECT * FROM trip_fares WHERE trip_id = ${input.tripId}::uuid`
						]);
						if (seatRows.length !== uniqueSeatIds.length) {
							throw new AppError('SEAT_UNAVAILABLE', 409);
						}

						const { items, totalAmountIdr } = calculateBookingPricing(
							seatRows.map((s) => ({ id: String(s.id), seatClass: s.seat_class })),
							fareRows.map(mapTripFare)
						);
						const priceMap = new Map(items.map((i) => [i.vehicleSeatId, i.priceIdr]));

						let insertedBookingId: string | null = null;
						for (let attempt = 0; attempt < 5; attempt++) {
							const code = generateBookingCode();
							try {
								const [bRow] = await tx<Array<{ id: string }>>`
									INSERT INTO bookings (
										booking_code, trip_id, user_id, created_by_user_id, channel,
										contact_name, contact_phone, contact_email, status, total_amount_idr,
										expires_at, idempotency_key
									)
									VALUES (
										${code}, ${input.tripId}::uuid, ${input.userId}::uuid, ${input.userId}::uuid, 'online',
										${input.contactName}, ${input.contactPhone}, ${input.contactEmail}, 'pending_payment', ${totalAmountIdr},
										now() + (${input.holdMinutes} * interval '1 minute'), ${input.idempotencyKey}
									)
									RETURNING id::text AS id
								`;
								insertedBookingId = bRow.id;
								break;
							} catch (err) {
								if (isPgCode(err, '23505') && getPgConstraint(err).includes('idempotency')) {
									const [ex] = await tx<Array<{ id: string }>>`
										SELECT id::text AS id FROM bookings WHERE idempotency_key = ${input.idempotencyKey} LIMIT 1
									`;
									if (ex) return ex.id;
								}
								if (isPgCode(err, '23505') && getPgConstraint(err).includes('booking_code')) {
									continue;
								}
								throw err;
							}
						}
						if (!insertedBookingId) throw new AppError('CONFLICT', 409);

						// 4. Insert booking_seats in ascending vehicle_seat_id order via INSERT ... SELECT
						let insertedCount = 0;
						for (const reqSeat of sortedSeats) {
							const priceIdr = priceMap.get(reqSeat.vehicleSeatId) ?? 0;
							const inserted = await tx<Array<{ id: string }>>`
								INSERT INTO booking_seats (booking_id, trip_id, vehicle_seat_id, passenger_name, price_idr, status)
								SELECT ${insertedBookingId}::uuid, t.id, vs.id, ${reqSeat.passengerName}, ${priceIdr}, 'active'
								FROM vehicle_seats vs
								JOIN trips t ON t.vehicle_id = vs.vehicle_id
								WHERE t.id = ${input.tripId}::uuid
									AND vs.id = ${reqSeat.vehicleSeatId}::uuid
									AND vs.is_active = true
								RETURNING id::text AS id
							`;
							insertedCount += inserted.length;
						}
						if (insertedCount !== sortedSeats.length) {
							throw new AppError('SEAT_UNAVAILABLE', 409);
						}
						return insertedBookingId;
					});
				} catch (err) {
					if (isPgCode(err, '23505') && getPgConstraint(err) === 'uq_booking_seats_active') {
						const seats = await queryConflictingSeatLabels(rw, input.tripId, uniqueSeatIds);
						throw new AppError('SEAT_UNAVAILABLE', 409, { seats });
					}
					throw err;
				}
			});

			const detail = await this.getBookingById(bookingId);
			if (!detail) throw new AppError('INTERNAL', 500);
			return detail;
		},

		async createCounterBooking(input) {
			const rw = getDbWrite();
			if (input.seats.length < 1 || input.seats.length > input.maxSeatsPerBooking) {
				throw new AppError('VALIDATION_FAILED', 400);
			}
			const sortedSeats = [...input.seats].sort((a, b) =>
				a.vehicleSeatId.localeCompare(b.vehicleSeatId)
			);
			const uniqueSeatIds = [...new Set(sortedSeats.map((s) => s.vehicleSeatId))];
			if (uniqueSeatIds.length !== sortedSeats.length) {
				throw new AppError('VALIDATION_FAILED', 400);
			}

			let bookingId: string;
			try {
				bookingId = await rw.begin(async (tx) => {
					const [tripRow] = await tx<Row[]>`
						SELECT t.*, (now() < t.departure_at) AS bookable
						FROM trips t WHERE t.id = ${input.tripId}::uuid LIMIT 1
					`;
					if (!tripRow || tripRow.status !== 'scheduled' || !tripRow.bookable) {
						throw new AppError('TRIP_NOT_BOOKABLE', 409);
					}

					const expiredRows = await tx<Array<{ id: string }>>`
						UPDATE bookings SET status = 'expired', expires_at = NULL, updated_at = now()
						WHERE trip_id = ${input.tripId}::uuid AND status = 'pending_payment' AND expires_at <= now()
						RETURNING id::text AS id
					`;
					if (expiredRows.length > 0) {
						await tx`UPDATE booking_seats SET status = 'released' WHERE booking_id = ANY(${expiredRows.map((r) => r.id)}::uuid[])`;
					}

					const [seatRows, fareRows] = await Promise.all([
						tx<Row[]>`
							SELECT id, seat_class FROM vehicle_seats
							WHERE vehicle_id = ${tripRow.vehicle_id}::uuid AND id = ANY(${uniqueSeatIds}::uuid[]) AND is_active = true
						`,
						tx<Row[]>`SELECT * FROM trip_fares WHERE trip_id = ${input.tripId}::uuid`
					]);
					if (seatRows.length !== uniqueSeatIds.length) throw new AppError('SEAT_UNAVAILABLE', 409);

					const { items, totalAmountIdr } = calculateBookingPricing(
						seatRows.map((s) => ({ id: String(s.id), seatClass: s.seat_class })),
						fareRows.map(mapTripFare)
					);
					const priceMap = new Map(items.map((i) => [i.vehicleSeatId, i.priceIdr]));

					const code = generateBookingCode();
					const [bRow] = await tx<Array<{ id: string }>>`
						INSERT INTO bookings (
							booking_code, trip_id, user_id, created_by_user_id, channel,
							contact_name, contact_phone, contact_email, status, total_amount_idr,
							confirmed_at
						)
						VALUES (
							${code}, ${input.tripId}::uuid, NULL, ${input.staffUserId}::uuid, 'counter',
							${input.contactName}, ${input.contactPhone}, ${input.contactEmail}, 'confirmed', ${totalAmountIdr},
							now()
						)
						RETURNING id::text AS id
					`;

					for (const reqSeat of sortedSeats) {
						const ticketCode = await generateUniqueTicketCodeTx(tx as unknown as Sql);
						const priceIdr = priceMap.get(reqSeat.vehicleSeatId) ?? 0;
						const ins = await tx<Array<{ id: string }>>`
							INSERT INTO booking_seats (booking_id, trip_id, vehicle_seat_id, passenger_name, price_idr, status, ticket_code)
							SELECT ${bRow.id}::uuid, t.id, vs.id, ${reqSeat.passengerName}, ${priceIdr}, 'active', ${ticketCode}
							FROM vehicle_seats vs
							JOIN trips t ON t.vehicle_id = vs.vehicle_id
							WHERE t.id = ${input.tripId}::uuid AND vs.id = ${reqSeat.vehicleSeatId}::uuid AND vs.is_active = true
							RETURNING id::text AS id
						`;
						if (ins.length !== 1) throw new AppError('SEAT_UNAVAILABLE', 409);
					}

					await tx`
						INSERT INTO payments (booking_id, method, amount_idr, status, verified_by_user_id, verified_at)
						VALUES (${bRow.id}::uuid, 'cash', ${totalAmountIdr}, 'verified', ${input.staffUserId}::uuid, now())
					`;
					return bRow.id;
				});
			} catch (err) {
				if (isPgCode(err, '23505') && getPgConstraint(err) === 'uq_booking_seats_active') {
					const seats = await queryConflictingSeatLabels(rw, input.tripId, uniqueSeatIds);
					throw new AppError('SEAT_UNAVAILABLE', 409, { seats });
				}
				throw err;
			}

			const detail = await this.getBookingById(bookingId);
			if (!detail) throw new AppError('INTERNAL', 500);
			return detail;
		},

		async getBookingByCode(bookingCode) {
			const rw = getDbWrite();
			const norm = normalizeLookupCode(bookingCode);
			const rows = await withRetry(
				() => rw<Row[]>`SELECT * FROM bookings WHERE booking_code = ${norm} LIMIT 1`
			);
			if (!rows[0]) return null;
			const [detail] = await hydrateBookingDetails(rw, rows);
			return detail;
		},

		async getBookingById(bookingId) {
			const rw = getDbWrite();
			const rows = await withRetry(
				() => rw<Row[]>`SELECT * FROM bookings WHERE id = ${bookingId}::uuid LIMIT 1`
			);
			if (!rows[0]) return null;
			const [detail] = await hydrateBookingDetails(rw, rows);
			return detail;
		},

		async listUserBookings(userId, status, page, pageSize) {
			const rw = getDbWrite();
			const rows = status
				? await rw<Row[]>`SELECT * FROM bookings WHERE user_id = ${userId}::uuid AND status = ${status} ORDER BY created_at DESC`
				: await rw<Row[]>`SELECT * FROM bookings WHERE user_id = ${userId}::uuid ORDER BY created_at DESC`;
			const total = rows.length;
			const totalPages = Math.max(1, Math.ceil(total / pageSize));
			const safePage = Math.max(1, Math.min(page, totalPages));
			const slice = rows.slice((safePage - 1) * pageSize, safePage * pageSize);
			const items = await hydrateBookingDetails(rw, slice);
			return { items, page: safePage, pageSize, total, totalPages };
		},

		async searchBookingsStaff(input) {
			const rw = getDbWrite();
			const q = input.query?.trim() ?? '';
			const like = `%${q}%`;
			const rows = await rw<Row[]>`
				SELECT DISTINCT b.*
				FROM bookings b
				LEFT JOIN booking_seats bs ON bs.booking_id = b.id
				WHERE 1=1
					${input.status ? rw`AND b.status = ${input.status}` : rw``}
					${q ? rw`AND (b.booking_code ILIKE ${like} OR b.contact_phone ILIKE ${like} OR b.contact_name ILIKE ${like} OR bs.passenger_name ILIKE ${like})` : rw``}
				ORDER BY b.created_at DESC
			`;
			const total = rows.length;
			const totalPages = Math.max(1, Math.ceil(total / input.pageSize));
			const safePage = Math.max(1, Math.min(input.page, totalPages));
			const slice = rows.slice((safePage - 1) * input.pageSize, safePage * input.pageSize);
			const items = await hydrateBookingDetails(rw, slice);
			return { items, page: safePage, pageSize: input.pageSize, total, totalPages };
		},

		async uploadPaymentProof(bookingId, proofFileName, ownerUserId) {
			const rw = getDbWrite();
			return rw.begin(async (tx) => {
				const [bRow] = await tx<Row[]>`
					SELECT *, (expires_at IS NOT NULL AND expires_at <= now()) AS is_expired
					FROM bookings WHERE id = ${bookingId}::uuid FOR UPDATE
				`;
				if (!bRow || String(bRow.user_id) !== ownerUserId) throw new AppError('NOT_FOUND', 404);
				if (bRow.status === 'pending_payment' && bRow.is_expired) {
					await tx`UPDATE bookings SET status = 'expired', expires_at = NULL, updated_at = now() WHERE id = ${bookingId}::uuid`;
					await tx`UPDATE booking_seats SET status = 'released' WHERE booking_id = ${bookingId}::uuid`;
					throw new AppError('HOLD_EXPIRED', 409);
				}
				if (!canTransitionBooking(bRow.status as BookingStatus, 'proof_uploaded')) {
					throw new AppError('BOOKING_STATE_INVALID', 409);
				}
				const [pRow] = await tx<Row[]>`
					INSERT INTO payments (booking_id, method, amount_idr, status, proof_file_name)
					VALUES (${bookingId}::uuid, 'bank_transfer', ${Number(bRow.total_amount_idr)}, 'pending', ${proofFileName})
					RETURNING *
				`;
				await tx`
					UPDATE bookings SET status = 'awaiting_verification', expires_at = NULL, updated_at = now()
					WHERE id = ${bookingId}::uuid
				`;
				return mapPayment(pRow);
			});
		},

		async getPaymentById(paymentId) {
			const rw = getDbWrite();
			const [pRow] = await rw<Row[]>`SELECT * FROM payments WHERE id = ${paymentId}::uuid LIMIT 1`;
			if (!pRow) return null;
			const payment = mapPayment(pRow);
			const booking = await this.getBookingById(payment.bookingId);
			if (!booking) return null;
			return { payment, booking };
		},

		async listPendingVerifications(): Promise<VerificationQueueItem[]> {
			const rw = getDbWrite();
			const pRows = await rw<Row[]>`
				SELECT p.*
				FROM payments p
				JOIN bookings b ON b.id = p.booking_id
				WHERE p.status = 'pending' AND b.status = 'awaiting_verification'
				ORDER BY p.created_at ASC
			`;
			if (pRows.length === 0) return [];
			const bIds = pRows.map((p) => String(p.booking_id));
			const bRows = await rw<Row[]>`SELECT * FROM bookings WHERE id = ANY(${bIds}::uuid[])`;
			const details = await hydrateBookingDetails(rw, bRows);
			const detailMap = new Map(details.map((d) => [d.id, d]));
			return pRows.map((pr) => {
				const payment = mapPayment(pr);
				const detail = detailMap.get(payment.bookingId)!;
				return { payment, booking: detail, trip: detail.trip };
			});
		},

		async verifyPayment(paymentId, staffUserId) {
			const rw = getDbWrite();
			const bookingId = await rw.begin(async (tx) => {
				const [pRow] = await tx<Row[]>`SELECT * FROM payments WHERE id = ${paymentId}::uuid FOR UPDATE`;
				if (!pRow || pRow.status !== 'pending') throw new AppError('NOT_FOUND', 404);
				const [bRow] = await tx<Row[]>`SELECT * FROM bookings WHERE id = ${pRow.booking_id}::uuid FOR UPDATE`;
				if (!bRow || !canTransitionBooking(bRow.status as BookingStatus, 'payment_verified')) {
					throw new AppError('BOOKING_STATE_INVALID', 409);
				}
				await tx`
					UPDATE payments SET status = 'verified', verified_by_user_id = ${staffUserId}::uuid, verified_at = now()
					WHERE id = ${paymentId}::uuid
				`;
				await tx`
					UPDATE bookings SET status = 'confirmed', confirmed_at = now(), expires_at = NULL, updated_at = now()
					WHERE id = ${bRow.id}::uuid
				`;
				const seats = await tx<Array<{ id: string }>>`
					SELECT id::text AS id FROM booking_seats
					WHERE booking_id = ${bRow.id}::uuid AND status = 'active' AND ticket_code IS NULL
				`;
				for (const s of seats) {
					const ticketCode = await generateUniqueTicketCodeTx(tx as unknown as Sql);
					await tx`UPDATE booking_seats SET ticket_code = ${ticketCode} WHERE id = ${s.id}::uuid`;
				}
				return String(bRow.id);
			});
			return (await this.getBookingById(bookingId))!;
		},

		async rejectPayment(paymentId, staffUserId, reason, holdMinutes) {
			const rw = getDbWrite();
			const bookingId = await rw.begin(async (tx) => {
				const [pRow] = await tx<Row[]>`SELECT * FROM payments WHERE id = ${paymentId}::uuid FOR UPDATE`;
				if (!pRow || pRow.status !== 'pending') throw new AppError('NOT_FOUND', 404);
				const [bRow] = await tx<Row[]>`SELECT * FROM bookings WHERE id = ${pRow.booking_id}::uuid FOR UPDATE`;
				if (!bRow || !canTransitionBooking(bRow.status as BookingStatus, 'payment_rejected')) {
					throw new AppError('BOOKING_STATE_INVALID', 409);
				}
				await tx`
					UPDATE payments
					SET status = 'rejected', reject_reason = ${reason}, verified_by_user_id = ${staffUserId}::uuid, verified_at = now()
					WHERE id = ${paymentId}::uuid
				`;
				await tx`
					UPDATE bookings
					SET status = 'pending_payment', expires_at = now() + (${holdMinutes} * interval '1 minute'), updated_at = now()
					WHERE id = ${bRow.id}::uuid
				`;
				return String(bRow.id);
			});
			return (await this.getBookingById(bookingId))!;
		},

		async cancelBookingCustomer(bookingId, ownerUserId, cutoffHours, refundPercent) {
			const rw = getDbWrite();
			await rw.begin(async (tx) => {
				const [bRow] = await tx<Row[]>`SELECT * FROM bookings WHERE id = ${bookingId}::uuid FOR UPDATE`;
				if (!bRow || String(bRow.user_id) !== ownerUserId) throw new AppError('NOT_FOUND', 404);
				if (!canTransitionBooking(bRow.status as BookingStatus, 'cancel')) {
					throw new AppError('BOOKING_NOT_CANCELLABLE', 409);
				}
				const [tRow] = await tx<Row[]>`SELECT departure_at, now() AS now FROM trips WHERE id = ${bRow.trip_id}::uuid`;
				let refundAmount = 0;
				let refundStatus = 'none';
				if (bRow.status === 'confirmed') {
					if (!isWithinCustomerCancellationCutoff(new Date(tRow.now), new Date(tRow.departure_at), cutoffHours)) {
						throw new AppError('BOOKING_NOT_CANCELLABLE', 409);
					}
					const ref = calculatePolicyRefund(Number(bRow.total_amount_idr), refundPercent);
					refundAmount = ref.refundAmountIdr;
					refundStatus = ref.refundStatus;
				}
				await tx`
					UPDATE bookings
					SET status = 'cancelled', expires_at = NULL, cancelled_at = now(),
						cancelled_by_user_id = ${ownerUserId}::uuid, cancel_reason = 'Cancelled by customer',
						refund_amount_idr = ${refundAmount}, refund_status = ${refundStatus}, updated_at = now()
					WHERE id = ${bookingId}::uuid
				`;
				await tx`UPDATE booking_seats SET status = 'released' WHERE booking_id = ${bookingId}::uuid`;
			});
			return (await this.getBookingById(bookingId))!;
		},

		async cancelBookingStaff(bookingId, staffUserId, reason, refundChoice: RefundChoice, refundPercent) {
			const rw = getDbWrite();
			await rw.begin(async (tx) => {
				const [bRow] = await tx<Row[]>`SELECT * FROM bookings WHERE id = ${bookingId}::uuid FOR UPDATE`;
				if (!bRow) throw new AppError('NOT_FOUND', 404);
				if (!canTransitionBooking(bRow.status as BookingStatus, 'cancel')) {
					throw new AppError('BOOKING_NOT_CANCELLABLE', 409);
				}
				const [tRow] = await tx<Row[]>`SELECT departure_at, now() AS now FROM trips WHERE id = ${bRow.trip_id}::uuid`;
				if (bRow.status === 'confirmed' && new Date(tRow.now) >= new Date(tRow.departure_at)) {
					throw new AppError('BOOKING_NOT_CANCELLABLE', 409);
				}
				const ref = calculateStaffRefund(
					bRow.status as BookingStatus,
					Number(bRow.total_amount_idr),
					refundChoice,
					refundPercent
				);
				await tx`
					UPDATE bookings
					SET status = 'cancelled', expires_at = NULL, cancelled_at = now(),
						cancelled_by_user_id = ${staffUserId}::uuid, cancel_reason = ${reason},
						refund_amount_idr = ${ref.refundAmountIdr}, refund_status = ${ref.refundStatus}, updated_at = now()
					WHERE id = ${bookingId}::uuid
				`;
				await tx`UPDATE booking_seats SET status = 'released' WHERE booking_id = ${bookingId}::uuid`;
			});
			return (await this.getBookingById(bookingId))!;
		},

		async markRefundPaid(bookingId, _staffUserId, refundNote) {
			const rw = getDbWrite();
			const rows = await rw<Row[]>`
				UPDATE bookings
				SET refund_status = 'refunded', refunded_at = now(), refund_note = ${refundNote}, updated_at = now()
				WHERE id = ${bookingId}::uuid AND refund_status = 'pending'
				RETURNING id
			`;
			if (rows.length === 0) throw new AppError('BOOKING_STATE_INVALID', 409);
			return (await this.getBookingById(bookingId))!;
		},

		async checkInTicket(ticketCode, staffUserId): Promise<CheckInResult> {
			const rw = getDbWrite();
			const norm = normalizeLookupCode(ticketCode);
			// Single atomic UPDATE per Section 4.8
			const updated = await rw<Row[]>`
				UPDATE booking_seats bs
				SET checked_in_at = now(), checked_in_by_user_id = ${staffUserId}::uuid
				FROM bookings b, trips t, routes r, stations so, stations sd, vehicle_seats vs
				WHERE bs.ticket_code = ${norm}
					AND bs.status = 'active'
					AND bs.checked_in_at IS NULL
					AND b.id = bs.booking_id
					AND b.status = 'confirmed'
					AND t.id = bs.trip_id
					AND t.status = 'scheduled'
					AND r.id = t.route_id
					AND so.id = r.origin_station_id
					AND sd.id = r.destination_station_id
					AND vs.id = bs.vehicle_seat_id
				RETURNING b.booking_code, bs.ticket_code, bs.passenger_name, vs.seat_label,
					(so.code || ' → ' || sd.code) AS route_label, t.departure_at, bs.checked_in_at
			`;
			if (updated[0]) {
				const r = updated[0];
				return {
					bookingCode: String(r.booking_code),
					ticketCode: String(r.ticket_code),
					passengerName: String(r.passenger_name),
					seatLabel: String(r.seat_label),
					routeLabel: String(r.route_label),
					departureAt: new Date(r.departure_at),
					checkedInAt: new Date(r.checked_in_at)
				};
			}

			// Diagnose why UPDATE matched 0 rows
			const [diag] = await rw<Row[]>`
				SELECT bs.status, bs.checked_in_at, u.full_name AS checked_in_by, b.status AS booking_status, t.status AS trip_status
				FROM booking_seats bs
				JOIN bookings b ON b.id = bs.booking_id
				JOIN trips t ON t.id = bs.trip_id
				LEFT JOIN users u ON u.id = bs.checked_in_by_user_id
				WHERE bs.ticket_code = ${norm}
				LIMIT 1
			`;
			if (
				diag &&
				diag.status === 'active' &&
				diag.booking_status === 'confirmed' &&
				diag.trip_status === 'scheduled' &&
				diag.checked_in_at
			) {
				throw new AppError('TICKET_ALREADY_CHECKED_IN', 409, {
					checkedInAt: new Date(diag.checked_in_at).toISOString(),
					checkedInBy: diag.checked_in_by ?? null
				});
			}
			throw new AppError('TICKET_NOT_VALID', 404);
		},

		async getTripManifest(tripId) {
			const rw = getDbWrite();
			const trip = await this.getTripSummary(tripId);
			if (!trip) return null;
			const rows = await rw<Row[]>`
				SELECT vs.seat_label, vs.seat_class, bs.passenger_name, b.booking_code, bs.ticket_code, bs.checked_in_at
				FROM booking_seats bs
				JOIN bookings b ON b.id = bs.booking_id
				JOIN vehicle_seats vs ON vs.id = bs.vehicle_seat_id
				WHERE bs.trip_id = ${tripId}::uuid
					AND bs.status = 'active'
					AND b.status = 'confirmed'
					AND bs.ticket_code IS NOT NULL
				ORDER BY vs.row_number ASC, vs.column_number ASC
			`;
			const manifestRows: TripManifestRow[] = rows.map((r) => ({
				seatLabel: String(r.seat_label),
				seatClass: r.seat_class,
				passengerName: String(r.passenger_name),
				bookingCode: String(r.booking_code),
				ticketCode: String(r.ticket_code),
				checkedInAt: r.checked_in_at ? new Date(r.checked_in_at) : null
			}));
			return { trip, rows: manifestRows };
		},

		async expireStaleBookings() {
			const rw = getDbWrite();
			return rw.begin(async (tx) => {
				const [{ locked }] = await tx<Array<{ locked: boolean }>>`
					SELECT pg_try_advisory_xact_lock(${SWEEPER_LOCK_KEY}::bigint) AS locked
				`;
				if (!locked) return 0;

				const expired = await tx<Array<{ id: string }>>`
					UPDATE bookings b
					SET status = 'expired', expires_at = NULL, updated_at = now()
					FROM trips t
					WHERE t.id = b.trip_id
						AND (
							(b.status = 'pending_payment' AND b.expires_at IS NOT NULL AND b.expires_at <= now())
							OR (b.status IN ('pending_payment', 'awaiting_verification') AND t.departure_at <= now())
						)
					RETURNING b.id::text AS id
				`;
				if (expired.length > 0) {
					const ids = expired.map((r) => r.id);
					await tx`UPDATE booking_seats SET status = 'released' WHERE booking_id = ANY(${ids}::uuid[])`;
				}
				return expired.length;
			});
		},

		async getSalesReport(startUtc, endUtc, timeZone): Promise<SalesReportRow[]> {
			return queryReadWithFallback(async (sql) => {
				const rows = await sql<Row[]>`
					SELECT b.id, b.total_amount_idr, b.confirmed_at, b.refund_amount_idr, b.refund_status, b.refunded_at,
						(so.code || ' → ' || sd.code) AS route_label,
						(SELECT count(*)::int FROM booking_seats bs WHERE bs.booking_id = b.id) AS seat_count
					FROM bookings b
					JOIN trips t ON t.id = b.trip_id
					JOIN routes r ON r.id = t.route_id
					JOIN stations so ON so.id = r.origin_station_id
					JOIN stations sd ON sd.id = r.destination_station_id
					WHERE (b.confirmed_at >= ${startUtc} AND b.confirmed_at < ${endUtc})
						OR (b.refund_status = 'refunded' AND b.refunded_at >= ${startUtc} AND b.refunded_at < ${endUtc})
				`;
				const map = new Map<string, SalesReportRow>();
				for (const r of rows) {
					const routeLabel = String(r.route_label);
					if (r.confirmed_at) {
						const cAt = new Date(r.confirmed_at);
						if (cAt >= startUtc && cAt < endUtc) {
							const day = formatZonedDate(cAt, timeZone);
							const k = `${day}||${routeLabel}`;
							const agg = map.get(k) ?? {
								day,
								routeLabel,
								bookingsConfirmed: 0,
								ticketsSold: 0,
								grossIdr: 0,
								refundsIdr: 0,
								netIdr: 0
							};
							agg.bookingsConfirmed += 1;
							agg.ticketsSold += Number(r.seat_count);
							agg.grossIdr += Number(r.total_amount_idr);
							agg.netIdr = agg.grossIdr - agg.refundsIdr;
							map.set(k, agg);
						}
					}
					if (r.refund_status === 'refunded' && r.refunded_at) {
						const rAt = new Date(r.refunded_at);
						if (rAt >= startUtc && rAt < endUtc) {
							const day = formatZonedDate(rAt, timeZone);
							const k = `${day}||${routeLabel}`;
							const agg = map.get(k) ?? {
								day,
								routeLabel,
								bookingsConfirmed: 0,
								ticketsSold: 0,
								grossIdr: 0,
								refundsIdr: 0,
								netIdr: 0
							};
							agg.refundsIdr += Number(r.refund_amount_idr);
							agg.netIdr = agg.grossIdr - agg.refundsIdr;
							map.set(k, agg);
						}
					}
				}
				return [...map.values()].sort(
					(a, b) => a.day.localeCompare(b.day) || a.routeLabel.localeCompare(b.routeLabel)
				);
			});
		},

		async getOccupancyReport(startUtc, endUtc): Promise<OccupancyReportRow[]> {
			return queryReadWithFallback(async (sql) => {
				const rows = await sql<Row[]>`
					SELECT t.id AS trip_id, t.departure_at, (so.code || ' → ' || sd.code) AS route_label, v.name AS vehicle_name,
						(SELECT count(*)::int FROM vehicle_seats vs WHERE vs.vehicle_id = t.vehicle_id AND vs.is_active = true) AS active_seats,
						(
							SELECT count(*)::int
							FROM booking_seats bs
							JOIN bookings b ON b.id = bs.booking_id
							WHERE bs.trip_id = t.id AND bs.status = 'active' AND b.status = 'confirmed'
						) AS seats_sold
					FROM trips t
					JOIN routes r ON r.id = t.route_id
					JOIN stations so ON so.id = r.origin_station_id
					JOIN stations sd ON sd.id = r.destination_station_id
					JOIN vehicles v ON v.id = t.vehicle_id
					WHERE t.departure_at >= ${startUtc} AND t.departure_at < ${endUtc}
					ORDER BY t.departure_at ASC
				`;
				return rows.map((r) => {
					const activeSeats = Number(r.active_seats);
					const seatsSold = Number(r.seats_sold);
					return {
						tripId: String(r.trip_id),
						departureAt: new Date(r.departure_at),
						routeLabel: String(r.route_label),
						vehicleName: String(r.vehicle_name),
						activeSeats,
						seatsSold,
						occupancyPercent:
							activeSeats > 0 ? Math.round((seatsSold / activeSeats) * 1000) / 10 : 0
					};
				});
			});
		},

		async writeAuditLog(input) {
			const rw = getDbWrite();
			await rw`
				INSERT INTO audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
				VALUES (${input.actorUserId}::uuid, ${input.action}, ${input.entityType}, ${input.entityId}, ${JSON.stringify(input.metadata ?? {})}::jsonb)
			`;
		},

		async listAuditLogs(input): Promise<PaginatedResult<ReturnType<typeof mapAuditLog>>> {
			return queryReadWithFallback(async (sql) => {
				const rows = await sql<Row[]>`
					SELECT a.*, u.email AS actor_email
					FROM audit_logs a
					LEFT JOIN users u ON u.id = a.actor_user_id
					WHERE 1=1
						${input.action ? sql`AND a.action = ${input.action}` : sql``}
						${input.actorUserId ? sql`AND a.actor_user_id = ${input.actorUserId}::uuid` : sql``}
						${input.startUtc ? sql`AND a.created_at >= ${input.startUtc}` : sql``}
						${input.endUtc ? sql`AND a.created_at < ${input.endUtc}` : sql``}
					ORDER BY a.created_at DESC
				`;
				const total = rows.length;
				const totalPages = Math.max(1, Math.ceil(total / input.pageSize));
				const safePage = Math.max(1, Math.min(input.page, totalPages));
				const slice = rows.slice((safePage - 1) * input.pageSize, safePage * input.pageSize);
				return { items: slice.map(mapAuditLog), page: safePage, pageSize: input.pageSize, total, totalPages };
			});
		},

		...createPostgresSupportMethods()
	};
}

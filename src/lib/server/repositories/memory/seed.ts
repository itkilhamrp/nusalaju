// Copyright (C) 2026 Transport Reservation Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { randomUUID, scryptSync, randomBytes } from 'node:crypto';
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
import { generateSeatLayout } from '#lib/domain/layout.ts';
import type { SupportMessage, SupportTicket } from '#lib/domain/support.ts';
import {
	SCRYPT_KEYLEN,
	SCRYPT_MAXMEM,
	SCRYPT_N,
	SCRYPT_P,
	SCRYPT_R,
	SCRYPT_SALT_BYTES
} from '../../auth/constants.ts';

export interface MemoryStore {
	users: Map<string, User>;
	sessions: Map<string, Session>;
	stations: Map<string, Station>;
	routes: Map<string, RouteRecord>;
	vehicles: Map<string, Vehicle>;
	vehicleSeats: Map<string, VehicleSeat>;
	trips: Map<string, Trip>;
	tripFares: Map<string, TripFare[]>;
	bookings: Map<string, Booking>;
	bookingSeats: Map<string, BookingSeat>;
	payments: Map<string, Payment>;
	settings: BusinessSettings;
	auditLogs: AuditLog[];
	supportTickets: Map<string, SupportTicket>;
	supportMessages: SupportMessage[];
}

function hashDemoPasswordSync(password: string): string {
	const salt = randomBytes(SCRYPT_SALT_BYTES);
	const derived = scryptSync(password, salt, SCRYPT_KEYLEN, {
		N: SCRYPT_N,
		r: SCRYPT_R,
		p: SCRYPT_P,
		maxmem: SCRYPT_MAXMEM
	});
	return `scrypt$N=${SCRYPT_N},r=${SCRYPT_R},p=${SCRYPT_P}$${salt.toString('hex')}$${derived.toString('hex')}`;
}

export function createSeededMemoryStore(): MemoryStore {
	const now = new Date();
	const demoHash = hashDemoPasswordSync('demo12345');

	const users = new Map<string, User>();
	const demoUsers: Array<{ email: string; fullName: string; phone: string; role: User['role'] }> = [
		{ email: 'superadmin@demo.test', fullName: 'Demo Super Admin', phone: '08110000000', role: 'super_admin' },
		{ email: 'admin@demo.test', fullName: 'Demo Admin', phone: '08110000001', role: 'admin' },
		{ email: 'staff@demo.test', fullName: 'Demo Counter Staff', phone: '08110000002', role: 'staff' },
		{ email: 'customer@demo.test', fullName: 'Demo Customer', phone: '08110000003', role: 'customer' }
	];
	for (const u of demoUsers) {
		const id = randomUUID();
		users.set(id, {
			id,
			email: u.email,
			fullName: u.fullName,
			phone: u.phone,
			passwordHash: demoHash,
			role: u.role,
			isActive: true,
			mustChangePassword: false,
			failedLoginCount: 0,
			lockedUntil: null,
			createdAt: now,
			updatedAt: now
		});
	}

	const stations = new Map<string, Station>();
	const stationList = [
		{ code: 'JKT', name: 'Terminal Kampung Rambutan', city: 'Jakarta', address: 'Jl. TB Simatupang, Jakarta Timur' },
		{ code: 'BDG', name: 'Terminal Leuwi Panjang', city: 'Bandung', address: 'Jl. Soekarno-Hatta, Bandung' },
		{ code: 'GMR', name: 'Stasiun Gambir', city: 'Jakarta', address: 'Jl. Medan Merdeka Timur, Jakarta Pusat' },
		{ code: 'SBY', name: 'Stasiun Surabaya Gubeng', city: 'Surabaya', address: 'Jl. Gubeng Masjid, Surabaya' },
		{ code: 'MER', name: 'Pelabuhan Merak', city: 'Cilegon', address: 'Dermaga Eksekutif Merak' },
		{ code: 'BKH', name: 'Pelabuhan Bakauheni', city: 'Lampung Selatan', address: 'Dermaga Eksekutif Bakauheni' }
	];
	const stationByCode = new Map<string, Station>();
	for (const s of stationList) {
		const st: Station = {
			id: randomUUID(),
			code: s.code,
			name: s.name,
			city: s.city,
			address: s.address,
			isActive: true,
			createdAt: now,
			updatedAt: now
		};
		stations.set(st.id, st);
		stationByCode.set(st.code, st);
	}

	const routes = new Map<string, RouteRecord>();
	const makeRoute = (orig: string, dest: string): RouteRecord => {
		const r: RouteRecord = {
			id: randomUUID(),
			originStationId: stationByCode.get(orig)!.id,
			destinationStationId: stationByCode.get(dest)!.id,
			isActive: true,
			createdAt: now,
			updatedAt: now
		};
		routes.set(r.id, r);
		return r;
	};
	const routeJktBdg = makeRoute('JKT', 'BDG');
	const routeBdgJkt = makeRoute('BDG', 'JKT');
	const routeGmrSby = makeRoute('GMR', 'SBY');
	const routeMerBkh = makeRoute('MER', 'BKH');

	const vehicles = new Map<string, Vehicle>();
	const vehicleSeats = new Map<string, VehicleSeat>();

	const makeVehicle = (
		code: string,
		name: string,
		transportMode: Vehicle['transportMode'],
		rows: number,
		columns: number,
		aisleAfter: number | null,
		ranges: Array<{ fromRow: number; toRow: number; seatClass: VehicleSeat['seatClass'] }>
	): Vehicle => {
		const v: Vehicle = {
			id: randomUUID(),
			code,
			name,
			transportMode,
			layoutRows: rows,
			layoutColumns: columns,
			layoutAisleAfter: aisleAfter,
			isActive: true,
			createdAt: now,
			updatedAt: now
		};
		vehicles.set(v.id, v);
		for (const spec of generateSeatLayout(rows, columns, aisleAfter, ranges)) {
			const seat: VehicleSeat = {
				id: randomUUID(),
				vehicleId: v.id,
				seatLabel: spec.seatLabel,
				rowNumber: spec.rowNumber,
				columnNumber: spec.columnNumber,
				seatClass: spec.seatClass,
				isActive: true,
				createdAt: now
			};
			vehicleSeats.set(seat.id, seat);
		}
		return v;
	};

	const busVehicle = makeVehicle('BUS-01', 'Nusantara Express 01', 'bus', 8, 4, 2, [
		{ fromRow: 1, toRow: 2, seatClass: 'executive' },
		{ fromRow: 3, toRow: 8, seatClass: 'economy' }
	]);
	const trainVehicle = makeVehicle('KA-ARGO-01', 'Argo Bromo Eksekutif', 'train', 10, 4, 2, [
		{ fromRow: 1, toRow: 4, seatClass: 'executive' },
		{ fromRow: 5, toRow: 10, seatClass: 'business' }
	]);
	const ferryVehicle = makeVehicle('KMP-SELAT-01', 'KMP Selat Sunda Express', 'ferry', 6, 6, 3, [
		{ fromRow: 1, toRow: 2, seatClass: 'business' },
		{ fromRow: 3, toRow: 6, seatClass: 'economy' }
	]);

	const trips = new Map<string, Trip>();
	const tripFares = new Map<string, TripFare[]>();

	const addTrip = (
		routeId: string,
		vehicleId: string,
		departureAt: Date,
		durationMinutes: number,
		fares: Array<{ seatClass: TripFare['seatClass']; priceIdr: number }>
	) => {
		const id = randomUUID();
		trips.set(id, {
			id,
			routeId,
			vehicleId,
			departureAt,
			arrivalAt: new Date(departureAt.getTime() + durationMinutes * 60_000),
			status: 'scheduled',
			cancelReason: null,
			createdAt: now,
			updatedAt: now
		});
		tripFares.set(
			id,
			fares.map((f) => ({ tripId: id, seatClass: f.seatClass, priceIdr: f.priceIdr }))
		);
	};

	// Seed trips for the next 7 days (starting +3 hours from now so today is immediately bookable)
	const baseDay = new Date(now.getTime() + 3 * 60 * 60 * 1000);
	baseDay.setUTCMinutes(0, 0, 0);

	for (let d = 0; d < 7; d++) {
		const depBusMorning = new Date(baseDay.getTime() + d * 86_400_000);
		addTrip(routeJktBdg.id, busVehicle.id, depBusMorning, 180, [
			{ seatClass: 'economy', priceIdr: 120_000 },
			{ seatClass: 'executive', priceIdr: 185_000 }
		]);

		const depBusReturn = new Date(depBusMorning.getTime() + 5 * 3_600_000);
		addTrip(routeBdgJkt.id, busVehicle.id, depBusReturn, 180, [
			{ seatClass: 'economy', priceIdr: 120_000 },
			{ seatClass: 'executive', priceIdr: 185_000 }
		]);

		const depTrain = new Date(depBusMorning.getTime() + 2 * 3_600_000);
		addTrip(routeGmrSby.id, trainVehicle.id, depTrain, 540, [
			{ seatClass: 'business', priceIdr: 420_000 },
			{ seatClass: 'executive', priceIdr: 650_000 }
		]);

		const depFerry = new Date(depBusMorning.getTime() + 1 * 3_600_000);
		addTrip(routeMerBkh.id, ferryVehicle.id, depFerry, 90, [
			{ seatClass: 'economy', priceIdr: 65_000 },
			{ seatClass: 'business', priceIdr: 115_000 }
		]);
	}

	const settings: BusinessSettings = {
		hold_minutes_bank_transfer: 60,
		online_sales_close_minutes: 60,
		max_seats_per_booking: 6,
		cancellation_cutoff_hours: 24,
		refund_percent: 100,
		bank_name: 'Bank Mandiri (Demo)',
		bank_account_number: '133-00-1234567-8',
		bank_account_holder: 'PT Nusalaju Transportasi',
		operator_name: 'Nusalaju Express',
		support_contact: '+62 21 5550 1234'
	};

	return {
		users,
		sessions: new Map(),
		stations,
		routes,
		vehicles,
		vehicleSeats,
		trips,
		tripFares,
		bookings: new Map(),
		bookingSeats: new Map(),
		payments: new Map(),
		settings,
		auditLogs: [],
		supportTickets: new Map(),
		supportMessages: []
	};
}

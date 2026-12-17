// Copyright (C) 2026 Transport Reservation Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { beforeEach, describe, expect, it } from 'vitest';
import { getRepository, resetRepositoryCache } from '#lib/server/repositories/index.ts';
import {
	executeSafeReadOnlyQuery,
	getDatabaseDiagnostics,
	validateReadOnlySql
} from '#lib/server/services/super-admin-db.service.ts';
import { executeSafeShellCommand } from '#lib/server/services/super-admin-shell.service.ts';
import {
	adminCreateUser,
	adminResetUserPassword,
	adminUpdateUser
} from '#lib/server/services/user.service.ts';
import {
	getRuntimeTelemetrySnapshot,
	normalizeTelemetryRoute,
	recordHttpTraffic,
	resetTelemetryForTest
} from '#lib/server/telemetry/traffic.service.ts';

describe('v1.0.17 Super Admin Role, Security & Diagnostics', () => {
	beforeEach(() => {
		resetRepositoryCache();
		resetTelemetryForTest();
	});

	it('seeds superadmin@demo.test with super_admin role', async () => {
		const repo = getRepository();
		const sa = await repo.findUserByEmail('superadmin@demo.test');
		expect(sa).toBeTruthy();
		expect(sa?.role).toBe('super_admin');
		expect(await repo.countActiveSuperAdmins()).toBe(1);
	});

	it('prevents operational admin from creating, modifying, or resetting super_admin', async () => {
		const repo = getRepository();
		const admin = await repo.findUserByEmail('admin@demo.test');
		const sa = await repo.findUserByEmail('superadmin@demo.test');
		expect(admin && sa).toBeTruthy();

		// Operational admin cannot create a super_admin
		await expect(
			adminCreateUser(
				{
					fullName: 'Rogue Root',
					email: 'rogue@demo.test',
					phone: '08120000111',
					tempPassword: 'password123',
					role: 'super_admin'
				},
				admin!.id,
				'admin'
			)
		).rejects.toMatchObject({ code: 'FORBIDDEN', httpStatus: 403 });

		// Operational admin cannot demote or deactivate an existing super_admin
		await expect(
			adminUpdateUser(sa!.id, { role: 'customer', isActive: false }, admin!.id, 'admin')
		).rejects.toMatchObject({ code: 'FORBIDDEN', httpStatus: 403 });

		// Operational admin cannot reset a super_admin password
		await expect(
			adminResetUserPassword(sa!.id, 'newpass1234', admin!.id, 'admin')
		).rejects.toMatchObject({ code: 'FORBIDDEN', httpStatus: 403 });
	});

	it('prevents demoting or deactivating the last active super_admin', async () => {
		const repo = getRepository();
		const sa = await repo.findUserByEmail('superadmin@demo.test');
		expect(sa).toBeTruthy();

		// Super admin cannot demote/deactivate themselves or leave 0 active super_admins
		await expect(
			adminUpdateUser(sa!.id, { role: 'admin', isActive: true }, sa!.id, 'super_admin')
		).rejects.toMatchObject({ code: 'FORBIDDEN', httpStatus: 403 });

		// After creating a second super_admin, super_admin can demote the second one (not themselves)
		const sa2 = await adminCreateUser(
			{
				fullName: 'Second Super Admin',
				email: 'sa2@demo.test',
				phone: '08120000222',
				tempPassword: 'password123',
				role: 'super_admin'
			},
			sa!.id,
			'super_admin'
		);
		expect(sa2.role).toBe('super_admin');
		expect(await repo.countActiveSuperAdmins()).toBe(2);

		const demoted = await adminUpdateUser(
			sa2.id,
			{ role: 'admin', isActive: true },
			sa!.id,
			'super_admin'
		);
		expect(demoted.role).toBe('admin');
		expect(await repo.countActiveSuperAdmins()).toBe(1);
	});

	it('strictly validates read-only SQL and redacts sensitive columns', async () => {
		expect(() => validateReadOnlySql('DELETE FROM users')).toThrowError();
		expect(() => validateReadOnlySql('DROP TABLE bookings')).toThrowError();
		expect(() => validateReadOnlySql('SELECT * FROM users; DROP TABLE users')).toThrowError();
		expect(() => validateReadOnlySql('SELECT * FROM users -- comment')).toThrowError();
		expect(() => validateReadOnlySql('SELECT * FROM users /* block */')).toThrowError();
		expect(() => validateReadOnlySql('UPDATE users SET role = \'super_admin\'')).toThrowError();
		expect(validateReadOnlySql('SELECT * FROM users LIMIT 10;')).toBe('SELECT * FROM users LIMIT 10');

		const repo = getRepository();
		const sa = await repo.findUserByEmail('superadmin@demo.test');
		const result = await executeSafeReadOnlyQuery('SELECT * FROM users LIMIT 5', sa!.id);
		expect(result.rowCount).toBeGreaterThan(0);
		expect(result.rows[0].passwordHash).toBe('[REDACTED]');

		const diag = await getDatabaseDiagnostics();
		expect(diag.engine).toBe('memory');
		expect(diag.tables.length).toBeGreaterThan(5);
	});

	it('executes allowlisted Safe Diagnostic Shell commands and blocks arbitrary OS commands', async () => {
		const repo = getRepository();
		const sa = await repo.findUserByEmail('superadmin@demo.test');

		const envRes = await executeSafeShellCommand('env', sa!.id);
		expect(envRes.exitCode).toBe(0);
		expect(envRes.output).toContain('SESSION_SECRET                   = [REDACTED]');
		expect(envRes.output).toContain('DATABASE_URL                     = [REDACTED]');

		const dbRes = await executeSafeShellCommand('db stats', sa!.id);
		expect(dbRes.exitCode).toBe(0);
		expect(dbRes.output).toContain('users');

		const blocked = await executeSafeShellCommand('rm -rf /', sa!.id);
		expect(blocked.exitCode).toBe(127);
		expect(blocked.output).toContain('Command not allowed or unknown');
	});

	it('records HTTP traffic telemetry and normalizes dynamic route parameters', () => {
		expect(normalizeTelemetryRoute('/trips/550e8400-e29b-41d4-a716-446655440000/book')).toBe(
			'/trips/:uuid/book'
		);
		expect(normalizeTelemetryRoute('/bookings/TR998877')).toBe('/bookings/:code');

		recordHttpTraffic('GET', '/super-admin', 200, 12.4);
		recordHttpTraffic('GET', '/api/super-admin/telemetry', 200, 4.2);
		recordHttpTraffic('GET', '/super-admin', 403, 2.1);

		const snap = getRuntimeTelemetrySnapshot();
		expect(snap.http.totalRequests).toBe(3);
		expect(snap.http.status2xx).toBe(2);
		expect(snap.http.status4xx).toBe(1);
		expect(snap.http.topRoutes[0].route).toBe('/super-admin');
		expect(snap.http.topRoutes[0].count).toBe(2);
	});
});

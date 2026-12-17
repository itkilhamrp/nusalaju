// Copyright (C) 2026 Transport Reservation Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { describe, it, expect, beforeAll } from 'vitest';
import { getRepository } from '#lib/server/repositories/index.ts';
import { changeOwnPassword, registerCustomer } from '#lib/server/services/user.service.ts';
import { AppError } from '#lib/server/errors.ts';

describe('v1.0.5 account password confirmation & security rules', () => {
	let testUserId = '';
	const initialPassword = 'OldPassword123!';

	beforeAll(async () => {
		const { user } = await registerCustomer({
			fullName: 'Pengguna Uji Akun',
			email: `v105-account-${Date.now()}@demo.test`,
			phone: '081234500105',
			password: initialPassword
		});
		testUserId = user.id;
	});

	it('rejects changeOwnPassword with PASSWORD_MISMATCH when confirmPassword differs', async () => {
		let caught: unknown = null;
		try {
			await changeOwnPassword(testUserId, {
				currentPassword: initialPassword,
				newPassword: 'NewPassword456!',
				confirmPassword: 'DifferentPassword789!'
			});
		} catch (err) {
			caught = err;
		}
		expect(caught).toBeInstanceOf(AppError);
		expect((caught as AppError).code).toBe('PASSWORD_MISMATCH');
		expect((caught as AppError).httpStatus).toBe(400);
	});

	it('rejects changeOwnPassword with PASSWORD_SAME_AS_CURRENT when newPassword equals currentPassword', async () => {
		let caught: unknown = null;
		try {
			await changeOwnPassword(testUserId, {
				currentPassword: initialPassword,
				newPassword: initialPassword,
				confirmPassword: initialPassword
			});
		} catch (err) {
			caught = err;
		}
		expect(caught).toBeInstanceOf(AppError);
		expect((caught as AppError).code).toBe('PASSWORD_SAME_AS_CURRENT');
		expect((caught as AppError).httpStatus).toBe(400);
	});

	it('succeeds when confirmPassword matches newPassword and differs from currentPassword', async () => {
		const nextPassword = 'NewSecurePassword999!';
		const result = await changeOwnPassword(testUserId, {
			currentPassword: initialPassword,
			newPassword: nextPassword,
			confirmPassword: nextPassword
		});
		expect(result.sessionToken).toBeTruthy();
		expect(result.expiresAt).toBeInstanceOf(Date);

		const repo = getRepository();
		const updated = await repo.findUserById(testUserId);
		expect(updated).toBeTruthy();
		expect(updated!.mustChangePassword).toBe(false);
	});
});

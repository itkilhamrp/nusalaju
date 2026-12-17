// Copyright (C) 2026 Transport Reservation Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { getRepository } from '#lib/server/repositories/index.ts';
import {
	adminCreateUser,
	adminResetUserPassword,
	adminUpdateUser,
	toSafeUser
} from '#lib/server/services/user.service.ts';
import { actionError, parsePageParam } from '#lib/server/http.ts';
import { AppError } from '#lib/server/errors.ts';

export const load: PageServerLoad = async ({ url }) => {
	const repo = getRepository();
	const page = parsePageParam(url);
	const usersPage = await repo.listUsers(page, 20);
	return {
		usersPage: {
			...usersPage,
			items: usersPage.items.map(toSafeUser)
		}
	};
};

export const actions: Actions = {
	create: async ({ request, locals }) => {
		if (!locals.user) throw redirect(303, '/login');
		const fd = await request.formData();
		const password = String(fd.get('password') ?? '');
		const confirmPassword = String(fd.get('confirmPassword') ?? '');
		try {
			if (fd.has('confirmPassword') && confirmPassword !== password) {
				throw new AppError('PASSWORD_MISMATCH', 400);
			}
			await adminCreateUser(
				{
					fullName: String(fd.get('name') ?? ''),
					email: String(fd.get('email') ?? ''),
					phone: String(fd.get('phone') ?? ''),
					tempPassword: password,
					role: String(fd.get('role') ?? 'staff')
				},
				locals.user.id,
				locals.user.role
			);
			return { created: true };
		} catch (err) {
			return actionError(err, locals.requestId);
		}
	},

	update: async ({ request, locals }) => {
		if (!locals.user) throw redirect(303, '/login');
		const fd = await request.formData();
		try {
			await adminUpdateUser(
				String(fd.get('userId') ?? ''),
				{
					role: String(fd.get('role') ?? 'customer') as 'customer' | 'staff' | 'admin',
					isActive: fd.get('isActive') === 'true'
				},
				locals.user.id,
				locals.user.role
			);
			return { updated: true };
		} catch (err) {
			return actionError(err, locals.requestId);
		}
	},

	resetPassword: async ({ request, locals }) => {
		if (!locals.user) throw redirect(303, '/login');
		const fd = await request.formData();
		const newPassword = String(fd.get('newPassword') ?? '');
		const confirmPassword = String(fd.get('confirmPassword') ?? '');
		try {
			if (fd.has('confirmPassword') && confirmPassword !== newPassword) {
				throw new AppError('PASSWORD_MISMATCH', 400);
			}
			await adminResetUserPassword(
				String(fd.get('userId') ?? ''),
				newPassword,
				locals.user.id,
				locals.user.role
			);
			return { resetDone: true };
		} catch (err) {
			return actionError(err, locals.requestId);
		}
	}
};

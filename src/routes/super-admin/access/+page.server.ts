// Copyright (C) 2026 Transport Reservation Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import type { UserRole } from '#lib/domain/types.ts';
import { AppError } from '#lib/server/errors.ts';
import { actionError, parsePageParam } from '#lib/server/http.ts';
import { getRepository } from '#lib/server/repositories/index.ts';
import {
	adminCreateUser,
	adminResetUserPassword,
	adminUpdateUser,
	toSafeUser
} from '#lib/server/services/user.service.ts';

export const load: PageServerLoad = async ({ url, locals }) => {
	const repo = getRepository();
	const page = parsePageParam(url);
	const [usersPage, activeSessions, activeSuperAdminCount] = await Promise.all([
		repo.listUsers(page, 50),
		repo.listActiveSessions(200),
		repo.countActiveSuperAdmins()
	]);

	return {
		usersPage: {
			...usersPage,
			items: usersPage.items.map(toSafeUser)
		},
		activeSessions,
		activeSuperAdminCount,
		currentSessionId: locals.sessionId
	};
};

export const actions: Actions = {
	createUser: async ({ request, locals }) => {
		if (!locals.user || locals.user.role !== 'super_admin') {
			throw redirect(303, '/login');
		}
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
					role: String(fd.get('role') ?? 'admin')
				},
				locals.user.id,
				locals.user.role
			);
			return { created: true };
		} catch (err) {
			return actionError(err, locals.requestId);
		}
	},

	updateUser: async ({ request, locals }) => {
		if (!locals.user || locals.user.role !== 'super_admin') {
			throw redirect(303, '/login');
		}
		const fd = await request.formData();
		try {
			await adminUpdateUser(
				String(fd.get('userId') ?? ''),
				{
					role: String(fd.get('role') ?? 'customer') as UserRole,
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
		if (!locals.user || locals.user.role !== 'super_admin') {
			throw redirect(303, '/login');
		}
		const fd = await request.formData();
		const userId = String(fd.get('userId') ?? '').trim();
		const newPassword = String(fd.get('newPassword') ?? '');
		try {
			if (!userId || newPassword.length < 8) {
				throw new AppError('VALIDATION_FAILED', 400);
			}
			await adminResetUserPassword(userId, newPassword, locals.user.id, locals.user.role);
			return { passwordReset: true };
		} catch (err) {
			return actionError(err, locals.requestId);
		}
	},

	revokeSession: async ({ request, locals }) => {
		if (!locals.user || locals.user.role !== 'super_admin') {
			throw redirect(303, '/login');
		}
		const fd = await request.formData();
		const sessionId = String(fd.get('sessionId') ?? '').trim();
		const targetUserId = String(fd.get('targetUserId') ?? '').trim();
		try {
			if (!sessionId) throw new AppError('VALIDATION_FAILED', 400);
			const repo = getRepository();
			await repo.deleteSessionById(sessionId);
			await repo.writeAuditLog({
				actorUserId: locals.user.id,
				action: 'super_admin.session_revoked',
				entityType: 'session',
				entityId: sessionId,
				metadata: { targetUserId }
			});
			return { revoked: true };
		} catch (err) {
			return actionError(err, locals.requestId);
		}
	},

	revokeUserSessions: async ({ request, locals }) => {
		if (!locals.user || locals.user.role !== 'super_admin') {
			throw redirect(303, '/login');
		}
		const fd = await request.formData();
		const targetUserId = String(fd.get('targetUserId') ?? '').trim();
		try {
			if (!targetUserId) throw new AppError('VALIDATION_FAILED', 400);
			const repo = getRepository();
			await repo.deleteUserSessions(targetUserId);
			await repo.writeAuditLog({
				actorUserId: locals.user.id,
				action: 'super_admin.user_sessions_revoked',
				entityType: 'user',
				entityId: targetUserId,
				metadata: {}
			});
			return { userSessionsRevoked: true };
		} catch (err) {
			return actionError(err, locals.requestId);
		}
	},

	revokeAllOtherSessions: async ({ locals }) => {
		if (!locals.user || locals.user.role !== 'super_admin') {
			throw redirect(303, '/login');
		}
		try {
			const repo = getRepository();
			const all = await repo.listActiveSessions(500);
			let revokedCount = 0;
			for (const s of all) {
				if (s.id === locals.sessionId) continue;
				await repo.deleteSessionById(s.id);
				revokedCount++;
			}
			await repo.writeAuditLog({
				actorUserId: locals.user.id,
				action: 'super_admin.emergency_revoke_sessions',
				entityType: 'session',
				entityId: 'all_other',
				metadata: { revokedCount }
			});
			return { allOtherRevoked: true, revokedCount };
		} catch (err) {
			return actionError(err, locals.requestId);
		}
	}
};

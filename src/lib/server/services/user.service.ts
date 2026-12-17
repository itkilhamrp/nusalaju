// Copyright (C) 2026 Transport Reservation Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { z } from 'zod';
import type { SafeUser, User, UserRole } from '#lib/domain/types.ts';
import {
	ACCOUNT_LOCKOUT_MS,
	MAX_FAILED_LOGIN_ATTEMPTS,
	PASSWORD_MAX_LENGTH,
	PASSWORD_MIN_LENGTH
} from '../auth/constants.ts';
import { hashPassword, verifyPassword } from '../auth/password.ts';
import { computeSessionExpiry, generateSessionToken, hashSessionToken } from '../auth/session.ts';
import { AppError } from '../errors.ts';
import { getRepository } from '../repositories/index.ts';

export function toSafeUser(user: User): SafeUser {
	const { passwordHash: _passwordHash, ...safe } = user;
	return safe;
}

export function normalizePhone(raw: string): string {
	return raw.trim().replace(/[\s-]+/g, '');
}

const phoneSchema = z
	.string()
	.transform((v) => normalizePhone(v))
	.refine((v) => /^[0-9]{8,15}$/.test(v), 'Invalid phone format');

const registerSchema = z.object({
	fullName: z.string().trim().min(2).max(100),
	email: z.string().trim().email().max(160),
	phone: phoneSchema,
	password: z.string().min(PASSWORD_MIN_LENGTH).max(PASSWORD_MAX_LENGTH)
});

const loginSchema = z.object({
	email: z.string().trim().email(),
	password: z.string().min(1).max(PASSWORD_MAX_LENGTH)
});

const adminCreateUserSchema = z.object({
	fullName: z.string().trim().min(2).max(100),
	email: z.string().trim().email().max(160),
	phone: phoneSchema,
	role: z.enum(['customer', 'staff', 'admin', 'super_admin']),
	tempPassword: z.string().min(PASSWORD_MIN_LENGTH).max(PASSWORD_MAX_LENGTH)
});

const changePasswordSchema = z.object({
	currentPassword: z.string().min(1).max(PASSWORD_MAX_LENGTH),
	newPassword: z.string().min(PASSWORD_MIN_LENGTH).max(PASSWORD_MAX_LENGTH)
});

export async function registerCustomer(raw: Record<string, unknown>): Promise<{
	user: SafeUser;
	sessionToken: string;
	expiresAt: Date;
}> {
	const parsed = registerSchema.safeParse(raw);
	if (!parsed.success) throw new AppError('VALIDATION_FAILED', 400, { issues: parsed.error.issues });

	const repo = getRepository();
	const passwordHash = await hashPassword(parsed.data.password);
	const user = await repo.createUser({
		email: parsed.data.email.toLowerCase(),
		fullName: parsed.data.fullName,
		phone: parsed.data.phone,
		passwordHash,
		role: 'customer',
		mustChangePassword: false
	});

	const sessionToken = generateSessionToken();
	const expiresAt = computeSessionExpiry();
	await repo.createSession(user.id, hashSessionToken(sessionToken), expiresAt);
	return { user: toSafeUser(user), sessionToken, expiresAt };
}

export async function loginWithPassword(raw: Record<string, unknown>): Promise<{
	user: SafeUser;
	sessionToken: string;
	expiresAt: Date;
}> {
	const parsed = loginSchema.safeParse(raw);
	if (!parsed.success) throw new AppError('INVALID_CREDENTIALS', 401);

	const repo = getRepository();
	const user = await repo.findUserByEmail(parsed.data.email);
	if (!user || !user.isActive) {
		throw new AppError('INVALID_CREDENTIALS', 401);
	}

	const now = new Date();
	if (user.lockedUntil && user.lockedUntil.getTime() > now.getTime()) {
		throw new AppError('ACCOUNT_LOCKED', 423);
	}

	const valid = await verifyPassword(parsed.data.password, user.passwordHash);
	if (!valid) {
		const nextCount = user.failedLoginCount + 1;
		const lockedUntil =
			nextCount >= MAX_FAILED_LOGIN_ATTEMPTS ? new Date(now.getTime() + ACCOUNT_LOCKOUT_MS) : null;
		await repo.updateUserLoginFailure(user.id, nextCount, lockedUntil);
		if (lockedUntil) {
			await repo.writeAuditLog({
				actorUserId: user.id,
				action: 'auth.account_locked',
				entityType: 'user',
				entityId: user.id,
				metadata: { failedAttempts: nextCount }
			});
			throw new AppError('ACCOUNT_LOCKED', 423);
		}
		throw new AppError('INVALID_CREDENTIALS', 401);
	}

	if (user.failedLoginCount > 0 || user.lockedUntil) {
		await repo.resetUserLoginFailure(user.id);
	}

	const sessionToken = generateSessionToken();
	const expiresAt = computeSessionExpiry(now);
	await repo.createSession(user.id, hashSessionToken(sessionToken), expiresAt);
	return { user: toSafeUser(user), sessionToken, expiresAt };
}

export async function changeOwnPassword(
	userId: string,
	raw: Record<string, unknown>
): Promise<{ sessionToken: string; expiresAt: Date }> {
	const parsed = changePasswordSchema.safeParse(raw);
	if (!parsed.success) throw new AppError('VALIDATION_FAILED', 400, { issues: parsed.error.issues });

	if (typeof raw.confirmPassword === 'string' && raw.confirmPassword !== parsed.data.newPassword) {
		throw new AppError('PASSWORD_MISMATCH', 400);
	}
	if (parsed.data.newPassword === parsed.data.currentPassword) {
		throw new AppError('PASSWORD_SAME_AS_CURRENT', 400);
	}

	const repo = getRepository();
	const user = await repo.findUserById(userId);
	if (!user) throw new AppError('NOT_FOUND', 404);
	const ok = await verifyPassword(parsed.data.currentPassword, user.passwordHash);
	if (!ok) throw new AppError('INVALID_CREDENTIALS', 401);

	const newHash = await hashPassword(parsed.data.newPassword);
	await repo.updateUserPassword(userId, newHash, false);
	await repo.deleteUserSessions(userId);

	const sessionToken = generateSessionToken();
	const expiresAt = computeSessionExpiry();
	await repo.createSession(userId, hashSessionToken(sessionToken), expiresAt);
	return { sessionToken, expiresAt };
}

export async function updateOwnProfile(
	userId: string,
	raw: Record<string, unknown>
): Promise<SafeUser> {
	const schema = z.object({
		fullName: z.string().trim().min(2).max(100),
		phone: phoneSchema
	});
	const parsed = schema.safeParse(raw);
	if (!parsed.success) throw new AppError('VALIDATION_FAILED', 400, { issues: parsed.error.issues });
	const user = await getRepository().updateUserProfile(userId, parsed.data.fullName, parsed.data.phone);
	return toSafeUser(user);
}

export async function adminCreateUser(
	raw: Record<string, unknown>,
	actorUserId: string,
	actorRole: UserRole = 'admin'
): Promise<SafeUser> {
	const parsed = adminCreateUserSchema.safeParse(raw);
	if (!parsed.success) throw new AppError('VALIDATION_FAILED', 400, { issues: parsed.error.issues });
	if (parsed.data.role === 'super_admin' && actorRole !== 'super_admin') {
		throw new AppError('FORBIDDEN', 403);
	}

	const repo = getRepository();
	const passwordHash = await hashPassword(parsed.data.tempPassword);
	const user = await repo.createUser({
		email: parsed.data.email.toLowerCase(),
		fullName: parsed.data.fullName,
		phone: parsed.data.phone,
		passwordHash,
		role: parsed.data.role,
		mustChangePassword: true
	});
	await repo.writeAuditLog({
		actorUserId,
		action: 'user.created',
		entityType: 'user',
		entityId: user.id,
		metadata: { role: user.role }
	});
	return toSafeUser(user);
}

export async function adminUpdateUser(
	targetUserId: string,
	patch: { role?: UserRole; isActive?: boolean },
	actorUserId: string,
	actorRole: UserRole = 'admin'
): Promise<SafeUser> {
	const repo = getRepository();
	const target = await repo.findUserById(targetUserId);
	if (!target) throw new AppError('NOT_FOUND', 404);

	// Anti-privilege-escalation: operational admin cannot modify super_admin or promote anyone to super_admin
	if (actorRole !== 'super_admin' && (target.role === 'super_admin' || patch.role === 'super_admin')) {
		throw new AppError('FORBIDDEN', 403);
	}

	if (targetUserId === actorUserId) {
		if (patch.isActive === false || (patch.role && patch.role !== target.role)) {
			throw new AppError('FORBIDDEN', 403);
		}
	}

	const removingSuperAdmin =
		target.role === 'super_admin' &&
		target.isActive &&
		(patch.isActive === false || (patch.role !== undefined && patch.role !== 'super_admin'));
	if (removingSuperAdmin) {
		const activeSuperAdmins = await repo.countActiveSuperAdmins();
		if (activeSuperAdmins <= 1) {
			throw new AppError('LAST_SUPER_ADMIN', 409);
		}
	}

	const removingAdmin =
		target.role === 'admin' &&
		target.isActive &&
		(patch.isActive === false || (patch.role !== undefined && patch.role !== 'admin'));
	if (removingAdmin) {
		const activeAdmins = await repo.countActiveAdmins();
		if (activeAdmins <= 1) {
			throw new AppError('CONFLICT', 409);
		}
	}

	const updated = await repo.updateUserAdmin(targetUserId, patch);
	if (patch.isActive === false) {
		await repo.deleteUserSessions(targetUserId);
	}
	await repo.writeAuditLog({
		actorUserId,
		action: 'user.updated',
		entityType: 'user',
		entityId: targetUserId,
		metadata: { role: updated.role, isActive: updated.isActive }
	});
	return toSafeUser(updated);
}

export async function adminResetUserPassword(
	targetUserId: string,
	tempPassword: string,
	actorUserId: string,
	actorRole: UserRole = 'admin'
): Promise<void> {
	if (tempPassword.length < PASSWORD_MIN_LENGTH || tempPassword.length > PASSWORD_MAX_LENGTH) {
		throw new AppError('VALIDATION_FAILED', 400);
	}
	const repo = getRepository();
	const target = await repo.findUserById(targetUserId);
	if (!target) throw new AppError('NOT_FOUND', 404);
	if (target.role === 'super_admin' && actorRole !== 'super_admin') {
		throw new AppError('FORBIDDEN', 403);
	}
	const hash = await hashPassword(tempPassword);
	await repo.updateUserPassword(targetUserId, hash, true);
	await repo.deleteUserSessions(targetUserId);
	await repo.writeAuditLog({
		actorUserId,
		action: 'user.password_reset',
		entityType: 'user',
		entityId: targetUserId,
		metadata: {}
	});
}

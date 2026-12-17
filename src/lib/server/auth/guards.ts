// Copyright (C) 2026 Transport Reservation Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { SafeUser, UserRole } from '#lib/domain/types.ts';
import { AppError } from '../errors.ts';

export function requireAuth(user: SafeUser | null | undefined): SafeUser {
	if (!user) {
		throw new AppError('UNAUTHENTICATED', 401);
	}
	if (!user.isActive) {
		throw new AppError('UNAUTHENTICATED', 401);
	}
	return user;
}

export function requireRole(
	user: SafeUser | null | undefined,
	allowedRoles: readonly UserRole[]
): SafeUser {
	const authed = requireAuth(user);
	if (!allowedRoles.includes(authed.role)) {
		throw new AppError('FORBIDDEN', 403);
	}
	return authed;
}

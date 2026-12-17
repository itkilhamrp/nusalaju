// Copyright (C) 2026 Transport Reservation Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { ErrorCode, Locale, SafeUser } from '#lib/domain/types.ts';

declare global {
	namespace App {
		interface Error {
			status?: number;
			code?: ErrorCode;
			message: string;
			details?: Record<string, unknown>;
		}
		interface Locals {
			user: SafeUser | null;
			sessionId: string | null;
			locale: Locale;
			timeZone: string;
			requestId: string;
		}
	}
}

export {};

// Copyright (C) 2026 Transport Reservation Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { ErrorCode } from '#lib/domain/types.ts';

export class AppError extends Error {
	public readonly code: ErrorCode;
	public readonly httpStatus: number;
	public readonly details?: Record<string, unknown>;

	constructor(code: ErrorCode, httpStatus: number, details?: Record<string, unknown>) {
		super(code);
		this.name = 'AppError';
		this.code = code;
		this.httpStatus = httpStatus;
		this.details = details;
	}
}

export function isAppError(err: unknown): err is AppError {
	return err instanceof AppError;
}

export function toPublicErrorPayload(err: unknown): {
	code: ErrorCode;
	httpStatus: number;
	details?: Record<string, unknown>;
} {
	if (isAppError(err)) {
		return {
			code: err.code,
			httpStatus: err.httpStatus,
			...(err.details ? { details: err.details } : {})
		};
	}
	return {
		code: 'INTERNAL',
		httpStatus: 500
	};
}

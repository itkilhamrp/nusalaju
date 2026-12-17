// Copyright (C) 2026 Transport Reservation Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

const TRANSIENT_NET_CODES = new Set(['ECONNRESET', 'ECONNREFUSED', 'EPIPE', 'ETIMEDOUT']);
const TRANSIENT_PG_CODES = new Set(['57P01', '57P02', '57P03', '25006', '08006', '08001']);

export function isTransientFailoverError(err: unknown): boolean {
	if (!err || typeof err !== 'object') return false;
	const code = (err as { code?: unknown }).code;
	if (typeof code === 'string') {
		if (TRANSIENT_NET_CODES.has(code) || TRANSIENT_PG_CODES.has(code)) {
			return true;
		}
	}
	const cause = (err as { cause?: unknown }).cause;
	if (cause && cause !== err) {
		return isTransientFailoverError(cause);
	}
	return false;
}

/**
 * Short exponential backoff retry (max 3 attempts) strictly for idempotent
 * operations (reads or whole transactions protected by idempotency_key / unique key).
 */
export async function withRetry<T>(
	fn: () => Promise<T>,
	options?: { maxAttempts?: number; baseDelayMs?: number }
): Promise<T> {
	const maxAttempts = options?.maxAttempts ?? 3;
	const baseDelayMs = options?.baseDelayMs ?? 120;
	let lastError: unknown;

	for (let attempt = 1; attempt <= maxAttempts; attempt++) {
		try {
			return await fn();
		} catch (err) {
			lastError = err;
			if (attempt >= maxAttempts || !isTransientFailoverError(err)) {
				throw err;
			}
			const delayMs = baseDelayMs * 2 ** (attempt - 1);
			await new Promise((resolve) => setTimeout(resolve, delayMs));
		}
	}

	throw lastError;
}

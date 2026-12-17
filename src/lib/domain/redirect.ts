// Copyright (C) 2026 Transport Reservation Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Validates a post-login redirect target as a safe relative path starting with
 * a single '/' (never '//', protocol-relative, or external URL).
 */
export function sanitizeRedirectTo(raw: string | null | undefined, fallback = '/'): string {
	if (!raw) return fallback;
	const trimmed = raw.trim();
	if (!trimmed.startsWith('/')) return fallback;
	if (trimmed.startsWith('//') || trimmed.startsWith('/\\')) return fallback;
	if (/[\r\n]/.test(trimmed)) return fallback;
	return trimmed;
}

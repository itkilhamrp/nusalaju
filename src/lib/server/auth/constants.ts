// Copyright (C) 2026 Transport Reservation Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

export const SESSION_COOKIE_NAME = 'session';
export const LOCALE_COOKIE_NAME = 'locale';
export const SESSION_TTL_DAYS = 7;
export const SESSION_TTL_MS = SESSION_TTL_DAYS * 24 * 60 * 60 * 1000;
export const SESSION_REFRESH_INTERVAL_MS = 60 * 60 * 1000; // 1 hour

export const MAX_FAILED_LOGIN_ATTEMPTS = 5;
export const ACCOUNT_LOCKOUT_MINUTES = 15;
export const ACCOUNT_LOCKOUT_MS = ACCOUNT_LOCKOUT_MINUTES * 60 * 1000;

export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 128;

// OWASP Password Storage Cheat Sheet (2026) compliant scrypt parameters:
// N = 2^15 (32768), r = 8, p = 3 -> 32 MiB memory cost.
export const SCRYPT_N = 32768;
export const SCRYPT_R = 8;
export const SCRYPT_P = 3;
export const SCRYPT_KEYLEN = 64;
export const SCRYPT_SALT_BYTES = 16;
export const SCRYPT_MAXMEM = 64 * 1024 * 1024;

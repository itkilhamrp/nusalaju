// Copyright (C) 2026 Nusalaju Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import { isValidIanaTimeZone } from '#lib/domain/time.ts';
import type { Locale } from '#lib/domain/types.ts';

export const PLACEHOLDER_SESSION_SECRET = 'CHANGE_ME_GENERATE_WITH_OPENSSL_RAND_HEX_32';
const GITHUB_REPO_RE = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;
const DEV_FALLBACK_SESSION_SECRET = 'dev-only-local-session-secret-not-for-production-32chars';

export interface AppEnv {
	NODE_ENV: string;
	DATA_SOURCE: 'memory' | 'postgres';
	DATABASE_URL: string | undefined;
	DATABASE_URL_RO: string | undefined;
	DB_PREPARE: boolean;
	DB_POOL_MAX: number;
	DB_CONNECT_TIMEOUT: number;
	DB_IDLE_TIMEOUT: number;
	DB_MAX_LIFETIME: number;
	SESSION_SECRET: string;
	HOST: string;
	PORT: number;
	ORIGIN: string | undefined;
	TRUSTED_ORIGINS: string[];
	PROTOCOL_HEADER: string | undefined;
	HOST_HEADER: string | undefined;
	ADDRESS_HEADER: string | undefined;
	BODY_SIZE_LIMIT: string;
	DEFAULT_LOCALE: Locale;
	APP_TIMEZONE: string;
	RUN_MIGRATIONS_ON_START: boolean;
	UPDATE_CHECK_ENABLED: boolean;
	GITHUB_REPO: string | undefined;
	LOG_LEVEL: 'debug' | 'info' | 'warn' | 'error';
	SUPPORT_QUEUE_TIMEOUT_MINUTES: number;
	SUPPORT_RESOLVE_TIMEOUT_MINUTES: number;
	SUPPORT_TAKEOVER_ESCALATION_SECONDS: number;
	APP_VERSION: string;
	DATA_DIR: string;
}

let dotEnvLoaded = false;

export function loadLocalDotEnv(cwd: string = process.cwd()): void {
	if (dotEnvLoaded) return;
	dotEnvLoaded = true;
	const envPath = path.join(cwd, '.env');
	if (!fs.existsSync(envPath)) return;
	const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
	for (const line of lines) {
		const trimmed = line.trim();
		if (!trimmed || trimmed.startsWith('#')) continue;
		const eq = trimmed.indexOf('=');
		if (eq <= 0) continue;
		const key = trimmed.slice(0, eq).trim();
		let value = trimmed.slice(eq + 1).trim();
		if (
			(value.startsWith('"') && value.endsWith('"')) ||
			(value.startsWith("'") && value.endsWith("'"))
		) {
			value = value.slice(1, -1);
		}
		if (process.env[key] === undefined) {
			process.env[key] = value;
		}
	}
}

function readSecretWithFileFallback(
	raw: Record<string, string | undefined>,
	key: string
): string | undefined {
	const direct = raw[key]?.trim();
	if (direct) return direct;
	const filePath = raw[`${key}_FILE`]?.trim();
	if (!filePath) return undefined;
	return fs.readFileSync(filePath, 'utf8').trim();
}

const boolSchema = z
	.string()
	.optional()
	.transform((v) => {
		if (v === undefined || v === '') return undefined;
		if (v === 'true' || v === '1') return true;
		if (v === 'false' || v === '0') return false;
		return v;
	})
	.pipe(z.boolean().optional());

const envSchema = z.object({
	NODE_ENV: z.string().default('development'),
	DATA_SOURCE: z.enum(['memory', 'postgres']).optional(),
	DATABASE_URL: z.string().url().optional(),
	DATABASE_URL_RO: z.string().url().optional(),
	DB_PREPARE: boolSchema.default(false),
	DB_POOL_MAX: z.coerce.number().int().min(1).max(100).default(10),
	DB_CONNECT_TIMEOUT: z.coerce.number().int().min(1).max(300).default(10),
	DB_IDLE_TIMEOUT: z.coerce.number().int().min(1).max(3600).default(20),
	DB_MAX_LIFETIME: z.coerce.number().int().min(60).max(86400).default(1800),
	SESSION_SECRET: z.string().optional(),
	HOST: z.string().default('0.0.0.0'),
	PORT: z.coerce.number().int().min(1).max(65535).default(3000),
	ORIGIN: z
		.string()
		.url()
		.refine((u) => !u.endsWith('/'), 'ORIGIN must not have a trailing slash')
		.optional(),
	TRUSTED_ORIGINS: z.string().optional(),
	PROTOCOL_HEADER: z.string().min(1).optional(),
	HOST_HEADER: z.string().min(1).optional(),
	ADDRESS_HEADER: z.string().min(1).optional(),
	BODY_SIZE_LIMIT: z.string().default('6M'),
	DEFAULT_LOCALE: z.enum(['id', 'en']).default('id'),
	APP_TIMEZONE: z
		.string()
		.default('Asia/Jakarta')
		.refine((tz) => isValidIanaTimeZone(tz), 'Invalid IANA timezone'),
	RUN_MIGRATIONS_ON_START: boolSchema.default(false),
	UPDATE_CHECK_ENABLED: boolSchema.default(false),
	GITHUB_REPO: z.string().regex(GITHUB_REPO_RE).optional(),
	LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error']).default('info'),
	SUPPORT_QUEUE_TIMEOUT_MINUTES: z.coerce.number().int().min(1).max(1440).default(15),
	SUPPORT_RESOLVE_TIMEOUT_MINUTES: z.coerce.number().int().min(1).max(1440).default(5),
	SUPPORT_TAKEOVER_ESCALATION_SECONDS: z.coerce.number().int().min(10).max(3600).default(120),
	APP_VERSION: z.string().default('v1.0.26'),
	DATA_DIR: z.string().default('./data')
});

export function parseEnv(rawInput: Record<string, string | undefined>): AppEnv {
	const databaseUrl = readSecretWithFileFallback(rawInput, 'DATABASE_URL');
	const databaseUrlRo = readSecretWithFileFallback(rawInput, 'DATABASE_URL_RO');
	const sessionSecretRaw = readSecretWithFileFallback(rawInput, 'SESSION_SECRET');

	const normalized: Record<string, string | undefined> = {
		...rawInput,
		DATABASE_URL: databaseUrl || undefined,
		DATABASE_URL_RO: databaseUrlRo || undefined,
		SESSION_SECRET: sessionSecretRaw || undefined,
		DATA_SOURCE: rawInput.DATA_SOURCE?.trim() || undefined,
		ORIGIN: rawInput.ORIGIN?.trim() || undefined,
		TRUSTED_ORIGINS: rawInput.TRUSTED_ORIGINS?.trim() || undefined,
		PROTOCOL_HEADER: rawInput.PROTOCOL_HEADER?.trim() || undefined,
		HOST_HEADER: rawInput.HOST_HEADER?.trim() || undefined,
		ADDRESS_HEADER: rawInput.ADDRESS_HEADER?.trim() || undefined,
		GITHUB_REPO: rawInput.GITHUB_REPO?.trim() || undefined
	};

	const parsed = envSchema.parse(normalized);
	const isProduction = parsed.NODE_ENV === 'production';

	const resolvedDataSource: 'memory' | 'postgres' =
		parsed.DATA_SOURCE ?? (parsed.DATABASE_URL ? 'postgres' : 'memory');

	if (isProduction && resolvedDataSource !== 'postgres') {
		throw new Error('Production startup aborted: DATA_SOURCE must be "postgres" in production.');
	}

	if (resolvedDataSource === 'postgres' && !parsed.DATABASE_URL) {
		throw new Error('Startup aborted: DATABASE_URL is required when DATA_SOURCE=postgres.');
	}

	if (parsed.SESSION_SECRET === PLACEHOLDER_SESSION_SECRET) {
		throw new Error(
			'Startup aborted: SESSION_SECRET must not be the default placeholder value.'
		);
	}

	if (isProduction) {
		if (!parsed.SESSION_SECRET || parsed.SESSION_SECRET.length < 32) {
			throw new Error(
				'Production startup aborted: SESSION_SECRET is required and must be at least 32 characters.'
			);
		}
		const hasDynamicProxyOrigin = Boolean(parsed.PROTOCOL_HEADER && parsed.HOST_HEADER);
		if (!parsed.ORIGIN && !hasDynamicProxyOrigin) {
			throw new Error(
				'Production startup aborted: ORIGIN is required in production (or configure both PROTOCOL_HEADER and HOST_HEADER for dynamic proxy origins such as Cloudflare Quick Tunnel).'
			);
		}
	} else if (parsed.SESSION_SECRET && parsed.SESSION_SECRET.length < 32) {
		throw new Error('Startup aborted: SESSION_SECRET must be at least 32 characters when set.');
	}

	if (parsed.UPDATE_CHECK_ENABLED && !parsed.GITHUB_REPO) {
		throw new Error(
			'Startup aborted: GITHUB_REPO is required when UPDATE_CHECK_ENABLED=true.'
		);
	}

	const trustedOrigins = (parsed.TRUSTED_ORIGINS ?? '')
		.split(',')
		.map((item) => item.trim().replace(/\/+$/, ''))
		.filter(Boolean)
		.map((item) => new URL(item).origin);

	return {
		NODE_ENV: parsed.NODE_ENV,
		DATA_SOURCE: resolvedDataSource,
		DATABASE_URL: parsed.DATABASE_URL,
		DATABASE_URL_RO: parsed.DATABASE_URL_RO ?? parsed.DATABASE_URL,
		DB_PREPARE: parsed.DB_PREPARE ?? false,
		DB_POOL_MAX: parsed.DB_POOL_MAX,
		DB_CONNECT_TIMEOUT: parsed.DB_CONNECT_TIMEOUT,
		DB_IDLE_TIMEOUT: parsed.DB_IDLE_TIMEOUT,
		DB_MAX_LIFETIME: parsed.DB_MAX_LIFETIME,
		SESSION_SECRET: parsed.SESSION_SECRET ?? DEV_FALLBACK_SESSION_SECRET,
		HOST: parsed.HOST,
		PORT: parsed.PORT,
		ORIGIN: parsed.ORIGIN,
		TRUSTED_ORIGINS: trustedOrigins,
		PROTOCOL_HEADER: parsed.PROTOCOL_HEADER,
		HOST_HEADER: parsed.HOST_HEADER,
		ADDRESS_HEADER: parsed.ADDRESS_HEADER,
		BODY_SIZE_LIMIT: parsed.BODY_SIZE_LIMIT,
		DEFAULT_LOCALE: parsed.DEFAULT_LOCALE,
		APP_TIMEZONE: parsed.APP_TIMEZONE,
		RUN_MIGRATIONS_ON_START: parsed.RUN_MIGRATIONS_ON_START ?? false,
		UPDATE_CHECK_ENABLED: parsed.UPDATE_CHECK_ENABLED ?? false,
		GITHUB_REPO: parsed.GITHUB_REPO,
		LOG_LEVEL: parsed.LOG_LEVEL,
		SUPPORT_QUEUE_TIMEOUT_MINUTES: parsed.SUPPORT_QUEUE_TIMEOUT_MINUTES,
		SUPPORT_RESOLVE_TIMEOUT_MINUTES: parsed.SUPPORT_RESOLVE_TIMEOUT_MINUTES,
		SUPPORT_TAKEOVER_ESCALATION_SECONDS: parsed.SUPPORT_TAKEOVER_ESCALATION_SECONDS,
		APP_VERSION: parsed.APP_VERSION,
		DATA_DIR: parsed.DATA_DIR
	};
}

let cachedEnv: AppEnv | null = null;

export function getEnv(): AppEnv {
	if (!cachedEnv) {
		loadLocalDotEnv();
		cachedEnv = parseEnv(process.env);
	}
	return cachedEnv;
}

export function resetEnvCache(): void {
	cachedEnv = null;
}

export function redactSecrets(input: string, env?: Partial<AppEnv>): string {
	let output = input.replace(
		/(postgres(?:ql)?:\/\/[^:\s/]+:)([^@\s/]+)(@)/gi,
		'$1***REDACTED***$3'
	);
	const secrets = [env?.SESSION_SECRET, env?.DATABASE_URL, env?.DATABASE_URL_RO].filter(
		(s): s is string => typeof s === 'string' && s.length >= 8
	);
	for (const secret of secrets) {
		output = output.replaceAll(secret, '***REDACTED***');
	}
	return output;
}

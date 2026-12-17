// Copyright (C) 2026 Transport Reservation Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { getEnv, redactSecrets } from './config/env.ts';

type LogLevel = 'debug' | 'info' | 'warn' | 'error';

const LEVEL_RANK: Record<LogLevel, number> = {
	debug: 10,
	info: 20,
	warn: 30,
	error: 40
};

function sanitizeValue(value: unknown, env?: ReturnType<typeof getEnv>): unknown {
	if (typeof value === 'string') {
		return redactSecrets(value, env);
	}
	if (value instanceof Error) {
		return {
			name: value.name,
			message: redactSecrets(value.message, env)
		};
	}
	if (Array.isArray(value)) {
		return value.map((item) => sanitizeValue(item, env));
	}
	if (value && typeof value === 'object') {
		const out: Record<string, unknown> = {};
		for (const [k, v] of Object.entries(value)) {
			if (/password|secret|token|authorization|cookie/i.test(k)) {
				out[k] = '***REDACTED***';
			} else {
				out[k] = sanitizeValue(v, env);
			}
		}
		return out;
	}
	return value;
}

function emit(level: LogLevel, message: string, context?: Record<string, unknown>): void {
	let env: ReturnType<typeof getEnv> | undefined;
	try {
		env = getEnv();
	} catch {
		env = undefined;
	}
	const minLevel = env?.LOG_LEVEL ?? 'info';
	if (LEVEL_RANK[level] < LEVEL_RANK[minLevel]) return;

	const entry = {
		ts: new Date().toISOString(),
		level,
		msg: redactSecrets(message, env),
		...(context ? (sanitizeValue(context, env) as Record<string, unknown>) : {})
	};
	const line = JSON.stringify(entry);
	if (level === 'error') {
		console.error(line);
	} else if (level === 'warn') {
		console.warn(line);
	} else {
		console.log(line);
	}
}

export const logger = {
	debug: (msg: string, ctx?: Record<string, unknown>) => emit('debug', msg, ctx),
	info: (msg: string, ctx?: Record<string, unknown>) => emit('info', msg, ctx),
	warn: (msg: string, ctx?: Record<string, unknown>) => emit('warn', msg, ctx),
	error: (msg: string, ctx?: Record<string, unknown>) => emit('error', msg, ctx)
};

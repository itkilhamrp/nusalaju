// Copyright (C) 2026 Nusalaju Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { RequestEvent } from '@sveltejs/kit';
import { AppError } from '../errors.ts';

interface RateBucket {
	timestamps: number[];
	expiresAt: number;
	limit: number;
	windowMs: number;
}

export interface RateLimitBucketSummary {
	key: string;
	hits: number;
	limit: number;
	windowMs: number;
	expiresInSeconds: number;
	isThrottled: boolean;
}

export interface RateLimitSnapshot {
	activeBucketCount: number;
	totalBlocked: number;
	buckets: RateLimitBucketSummary[];
}

const MAX_BUCKETS = 10_000;
const buckets = new Map<string, RateBucket>();
let totalBlocked = 0;

function pruneExpired(now: number): void {
	if (buckets.size < MAX_BUCKETS) return;
	for (const [key, bucket] of buckets) {
		if (bucket.expiresAt <= now) {
			buckets.delete(key);
		}
	}
	if (buckets.size >= MAX_BUCKETS) {
		const overflow = buckets.size - Math.floor(MAX_BUCKETS * 0.8);
		let removed = 0;
		for (const key of buckets.keys()) {
			buckets.delete(key);
			removed++;
			if (removed >= overflow) break;
		}
	}
}

export interface RateLimitResult {
	allowed: boolean;
	remaining: number;
	retryAfterSeconds: number;
}

export function checkRateLimit(
	key: string,
	limit: number,
	windowMs: number,
	now: number = Date.now()
): RateLimitResult {
	pruneExpired(now);
	const cutoff = now - windowMs;
	const existing = buckets.get(key);
	const recent = existing ? existing.timestamps.filter((ts) => ts > cutoff) : [];

	if (recent.length >= limit) {
		totalBlocked++;
		const oldest = recent[0] ?? now;
		const retryAfterMs = Math.max(1_000, oldest + windowMs - now);
		buckets.set(key, { timestamps: recent, expiresAt: now + windowMs, limit, windowMs });
		return {
			allowed: false,
			remaining: 0,
			retryAfterSeconds: Math.ceil(retryAfterMs / 1_000)
		};
	}

	recent.push(now);
	buckets.set(key, { timestamps: recent, expiresAt: now + windowMs, limit, windowMs });
	return {
		allowed: true,
		remaining: Math.max(0, limit - recent.length),
		retryAfterSeconds: 0
	};
}

export function getClientIp(event: Pick<RequestEvent, 'request' | 'getClientAddress'>): string {
	// Authoritative client IP injected by Cloudflare Edge / Cloudflare Tunnel
	const cfIp = event.request.headers.get('cf-connecting-ip')?.trim();
	if (cfIp) return cfIp;

	const xff = event.request.headers.get('x-forwarded-for');
	if (xff) {
		const first = xff.split(',')[0]?.trim();
		if (first) return first;
	}
	const realIp = event.request.headers.get('x-real-ip')?.trim();
	if (realIp) return realIp;
	try {
		return event.getClientAddress() || 'unknown';
	} catch {
		return 'unknown';
	}
}

export function enforceRateLimit(
	key: string,
	limit: number,
	windowMs: number,
	setHeaders?: RequestEvent['setHeaders']
): void {
	const res = checkRateLimit(key, limit, windowMs);
	if (!res.allowed) {
		if (setHeaders) {
			setHeaders({ 'retry-after': String(res.retryAfterSeconds) });
		}
		throw new AppError('RATE_LIMITED', 429, { retryAfterSeconds: res.retryAfterSeconds });
	}
}

export function getRateLimitSnapshot(now: number = Date.now()): RateLimitSnapshot {
	const list: RateLimitBucketSummary[] = [];
	for (const [key, bucket] of buckets) {
		if (bucket.expiresAt <= now) {
			buckets.delete(key);
			continue;
		}
		const cutoff = now - bucket.windowMs;
		const hits = bucket.timestamps.filter((ts) => ts > cutoff).length;
		if (hits === 0) {
			buckets.delete(key);
			continue;
		}
		list.push({
			key,
			hits,
			limit: bucket.limit,
			windowMs: bucket.windowMs,
			expiresInSeconds: Math.max(1, Math.ceil((bucket.expiresAt - now) / 1_000)),
			isThrottled: hits >= bucket.limit
		});
	}
	list.sort((a, b) => Number(b.isThrottled) - Number(a.isThrottled) || b.hits - a.hits);
	return {
		activeBucketCount: list.length,
		totalBlocked,
		buckets: list.slice(0, 100)
	};
}

export function clearRateLimitBucket(key: string): boolean {
	return buckets.delete(key);
}

export function clearAllRateLimitBuckets(): number {
	const count = buckets.size;
	buckets.clear();
	return count;
}

export function resetRateLimitsForTesting(): void {
	buckets.clear();
	totalBlocked = 0;
}

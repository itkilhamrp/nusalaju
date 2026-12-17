// Copyright (C) 2026 Transport Reservation Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { monitorEventLoopDelay } from 'node:perf_hooks';

export interface HttpTrafficSample {
	timestamp: number;
	method: string;
	route: string;
	status: number;
	durationMs: number;
}

export interface RouteTrafficStat {
	route: string;
	count: number;
	errors: number;
	avgMs: number;
	p95Ms: number;
}

export interface TrafficTelemetrySnapshot {
	startedAt: string;
	uptimeSeconds: number;
	nodeVersion: string;
	memory: {
		rssBytes: number;
		heapUsedBytes: number;
		heapTotalBytes: number;
		externalBytes: number;
	};
	eventLoopLagMs: {
		mean: number;
		p95: number;
		max: number;
	};
	http: {
		totalRequests: number;
		requestsLast60s: number;
		rpsLast60s: number;
		status2xx: number;
		status3xx: number;
		status4xx: number;
		status5xx: number;
		latencyMs: {
			avg: number;
			p50: number;
			p95: number;
			p99: number;
		};
		topRoutes: RouteTrafficStat[];
		recentRequests: HttpTrafficSample[];
	};
}

const MAX_SAMPLES = 1000;
const startedAt = new Date();
const samples: HttpTrafficSample[] = [];
let totalRequests = 0;
let status2xx = 0;
let status3xx = 0;
let status4xx = 0;
let status5xx = 0;

const elHistogram = monitorEventLoopDelay({ resolution: 20 });
elHistogram.enable();

/**
 * Normalize dynamic path segments (UUIDs, numeric IDs, booking/ticket codes) so route
 * aggregation stays bounded and never leaks user-specific identifiers.
 */
export function normalizeTelemetryRoute(pathname: string): string {
	return pathname
		.replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, ':uuid')
		.replace(/\/(TR|CS|TK)[A-Z0-9]{4,16}/gi, '/:code')
		.replace(/\/\d{2,}/g, '/:id');
}

export function recordHttpTraffic(
	method: string,
	pathname: string,
	status: number,
	durationMs: number
): void {
	// Skip static asset noise so telemetry focuses on application routes and APIs
	if (pathname.startsWith('/_app/') || pathname.startsWith('/images/') || pathname.startsWith('/favicon.')) {
		return;
	}
	totalRequests++;
	if (status >= 500) status5xx++;
	else if (status >= 400) status4xx++;
	else if (status >= 300) status3xx++;
	else status2xx++;

	const sample: HttpTrafficSample = {
		timestamp: Date.now(),
		method: method.toUpperCase(),
		route: normalizeTelemetryRoute(pathname),
		status,
		durationMs: Math.max(0, Math.round(durationMs * 10) / 10)
	};

	if (samples.length >= MAX_SAMPLES) {
		samples.shift();
	}
	samples.push(sample);
}

function percentile(sorted: number[], p: number): number {
	if (sorted.length === 0) return 0;
	const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
	return Math.round(sorted[idx] * 10) / 10;
}

export function getRuntimeTelemetrySnapshot(): TrafficTelemetrySnapshot {
	const now = Date.now();
	const cutoff60s = now - 60_000;
	let requestsLast60s = 0;

	const durations: number[] = [];
	const byRoute = new Map<string, { durations: number[]; errors: number }>();

	for (const s of samples) {
		if (s.timestamp >= cutoff60s) requestsLast60s++;
		durations.push(s.durationMs);
		let entry = byRoute.get(s.route);
		if (!entry) {
			entry = { durations: [], errors: 0 };
			byRoute.set(s.route, entry);
		}
		entry.durations.push(s.durationMs);
		if (s.status >= 400) entry.errors++;
	}

	durations.sort((a, b) => a - b);
	const avg =
		durations.length > 0
			? Math.round((durations.reduce((sum, v) => sum + v, 0) / durations.length) * 10) / 10
			: 0;

	const topRoutes: RouteTrafficStat[] = [...byRoute.entries()]
		.map(([route, stat]) => {
			const sorted = [...stat.durations].sort((a, b) => a - b);
			const routeAvg =
				sorted.length > 0
					? Math.round((sorted.reduce((sum, v) => sum + v, 0) / sorted.length) * 10) / 10
					: 0;
			return {
				route,
				count: sorted.length,
				errors: stat.errors,
				avgMs: routeAvg,
				p95Ms: percentile(sorted, 95)
			};
		})
		.sort((a, b) => b.count - a.count)
		.slice(0, 10);

	const mem = process.memoryUsage();
	const nsToMs = (ns: number) =>
		Number.isFinite(ns) && ns > 0 ? Math.round((ns / 1_000_000) * 100) / 100 : 0;

	return {
		startedAt: startedAt.toISOString(),
		uptimeSeconds: Math.floor(process.uptime()),
		nodeVersion: process.version,
		memory: {
			rssBytes: mem.rss,
			heapUsedBytes: mem.heapUsed,
			heapTotalBytes: mem.heapTotal,
			externalBytes: mem.external
		},
		eventLoopLagMs: {
			mean: nsToMs(elHistogram.mean),
			p95: nsToMs(elHistogram.percentile(95)),
			max: nsToMs(elHistogram.max)
		},
		http: {
			totalRequests,
			requestsLast60s,
			rpsLast60s: Math.round((requestsLast60s / 60) * 100) / 100,
			status2xx,
			status3xx,
			status4xx,
			status5xx,
			latencyMs: {
				avg,
				p50: percentile(durations, 50),
				p95: percentile(durations, 95),
				p99: percentile(durations, 99)
			},
			topRoutes,
			recentRequests: [...samples].reverse().slice(0, 30)
		}
	};
}

export function resetTelemetryForTest(): void {
	samples.length = 0;
	totalRequests = 0;
	status2xx = 0;
	status3xx = 0;
	status4xx = 0;
	status5xx = 0;
}

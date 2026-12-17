// Copyright (C) 2026 Nusalaju Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

export interface ClusterHealthResult {
	ok: boolean;
	schemaReady: boolean;
	mode: 'ha-split' | 'single' | 'memory-dev';
	rwNodeIp: string | null;
	rwIsReplica: boolean | null;
	roNodeIp: string | null;
	roIsReplica: boolean | null;
	latencyMs: number;
	version: string;
	timestamp: string;
}

export interface LiveProbeResult {
	ok: boolean;
	rwNodeIp: string | null;
	latencyMs: number;
	probeId: string;
}

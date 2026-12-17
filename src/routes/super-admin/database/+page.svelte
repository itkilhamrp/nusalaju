<!-- Copyright (C) 2026 Transport Reservation Contributors -->
<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->

<script lang="ts">
	import { enhance } from '$app/forms';
	import {
		Activity,
		AlertCircle,
		CheckCircle2,
		Database,
		Download,
		Play,
		ShieldCheck,
		Zap
	} from '@lucide/svelte';
	import SuperAdminShell from '#lib/components/super-admin/SuperAdminShell.svelte';
	import { t } from '#lib/i18n/index.ts';

	let { data, form } = $props();
	let sqlInput = $state('SELECT * FROM users LIMIT 20');
	let running = $state(false);
	let probing = $state(false);

	$effect(() => {
		if (typeof form?.sqlText === 'string' && form.sqlText.length > 0) {
			sqlInput = form.sqlText;
		}
	});

	const quickQueries = [
		{ label: 'users (20)', sql: 'SELECT * FROM users LIMIT 20' },
		{ label: 'sessions (20)', sql: 'SELECT * FROM sessions LIMIT 20' },
		{ label: 'bookings (20)', sql: 'SELECT * FROM bookings LIMIT 20' },
		{ label: 'support_tickets (20)', sql: 'SELECT * FROM support_tickets LIMIT 20' },
		{ label: 'audit_logs (20)', sql: 'SELECT * FROM audit_logs LIMIT 20' }
	];

	function formatCell(value: unknown): string {
		if (value === null || value === undefined) return 'NULL';
		if (typeof value === 'object') return JSON.stringify(value);
		return String(value);
	}

	function downloadResult(format: 'csv' | 'json') {
		if (!form || !('queryResult' in form) || !form.queryResult) return;
		const res = form.queryResult;
		let content = '';
		let mime = 'application/json;charset=utf-8';
		if (format === 'json') {
			content = JSON.stringify(res.rows, null, 2);
		} else {
			mime = 'text/csv;charset=utf-8';
			const esc = (v: unknown) => {
				const s = formatCell(v);
				const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
				return `"${safe.replace(/"/g, '""')}"`;
			};
			const lines = [
				res.columns.map(esc).join(','),
				...res.rows.map((r) => res.columns.map((c) => esc(r[c])).join(','))
			];
			content = lines.join('\n');
		}
		const blob = new Blob([content], { type: mime });
		const url = URL.createObjectURL(blob);
		const a = document.createElement('a');
		a.href = url;
		a.download = `nusalaju-sql-export.${format}`;
		a.click();
		URL.revokeObjectURL(url);
	}
</script>

<svelte:head>
	<title>{t(data.locale, 'superAdmin.databaseTitle')} — {t(data.locale, 'app.name')}</title>
</svelte:head>

<SuperAdminShell
	locale={data.locale}
	activePath="/super-admin/database"
	title={t(data.locale, 'superAdmin.databaseTitle')}
	subtitle={t(data.locale, 'superAdmin.databaseSubtitle')}
>
	{#snippet headerAction()}
		<form
			method="POST"
			action="?/probe"
			use:enhance={() => {
				probing = true;
				return async ({ update }) => {
					probing = false;
					await update({ reset: false });
				};
			}}
		>
			<button
				type="submit"
				disabled={probing}
				class="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#0066CC] px-3.5 text-sm font-semibold text-white transition-opacity hover:opacity-95 disabled:opacity-60"
			>
				<Zap class="h-4 w-4" aria-hidden="true" />
				<span>
					{probing
						? t(data.locale, 'common.loading')
						: data.locale === 'id'
							? 'Uji Tulis-Baca Live'
							: 'Run Live Write-Read Probe'}
				</span>
			</button>
		</form>
	{/snippet}

	{#if form && 'probeResult' in form && form.probeResult}
		<div
			role="status"
			class="flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900"
		>
			<CheckCircle2 class="h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
			<span>
				{data.locale === 'id'
					? `Live Probe OK — Node RW: ${form.probeResult.rwNodeIp ?? 'in-memory'} · Latensi: ${form.probeResult.latencyMs} ms`
					: `Live Probe OK — RW Node: ${form.probeResult.rwNodeIp ?? 'in-memory'} · Latency: ${form.probeResult.latencyMs} ms`}
			</span>
		</div>
	{/if}

	<!-- Storage Cluster & Engine Summary -->
	<div class="grid grid-cols-1 gap-4 sm:grid-cols-3">
		<div class="rounded-2xl border border-slate-200 bg-white p-4">
			<p class="text-xs font-semibold text-slate-500">
				{data.locale === 'id' ? 'Engine Aktif' : 'Active Engine'}
			</p>
			<p class="mt-1.5 font-mono text-xl font-bold text-slate-900">{data.diagnostics.engine}</p>
			<p class="mt-1 text-xs text-slate-600">
				Status:
				<span class="font-semibold text-emerald-700">
					{data.diagnostics.clusterHealth.ok ? 'OK' : 'DEGRADED'} ({data.diagnostics.clusterHealth.mode})
				</span>
			</p>
		</div>

		<div class="rounded-2xl border border-slate-200 bg-white p-4">
			<p class="text-xs font-semibold text-slate-500">
				{data.locale === 'id' ? 'Jumlah Tabel' : 'Table Count'}
			</p>
			<p class="mt-1.5 text-xl font-bold text-slate-900 tabular-nums">
				{data.diagnostics.tables.length}
			</p>
			<p class="mt-1 text-xs text-slate-600 tabular-nums">
				{data.diagnostics.totalRows.toLocaleString('id-ID')} {data.locale === 'id' ? 'total baris' : 'total rows'}
			</p>
		</div>

		<div class="rounded-2xl border border-slate-200 bg-white p-4">
			<p class="text-xs font-semibold text-slate-500">
				{data.locale === 'id' ? 'Proteksi Kueri' : 'Query Safeguards'}
			</p>
			<p class="mt-1.5 flex items-center gap-1.5 text-sm font-bold text-emerald-800">
				<ShieldCheck class="h-4 w-4 shrink-0" aria-hidden="true" />
				READ ONLY · 3s timeout
			</p>
			<p class="mt-1 text-xs text-slate-600">
				{data.locale === 'id'
					? 'Maks 100 baris · kolom rahasia otomatis disensor'
					: 'Max 100 rows · sensitive columns auto-redacted'}
			</p>
		</div>
	</div>

	<!-- Read-Only SQL Inspector -->
	<section class="rounded-2xl border border-slate-200 bg-white p-5">
		<div class="flex flex-wrap items-center justify-between gap-2">
			<h2 class="flex items-center gap-2 text-base font-bold text-slate-900">
				<Database class="h-4 w-4 text-[#0066CC]" aria-hidden="true" />
				{data.locale === 'id' ? 'Inspektor SQL Baca-Saja (Read-Only)' : 'Read-Only SQL Inspector'}
			</h2>
			<div class="flex flex-wrap gap-1.5">
				{#each quickQueries as q (q.label)}
					<button
						type="button"
						onclick={() => (sqlInput = q.sql)}
						class="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 font-mono text-[11px] font-semibold text-slate-700 transition-colors hover:border-[#0066CC]/40 hover:bg-[#EFF6FF] hover:text-[#0066CC]"
					>
						{q.label}
					</button>
				{/each}
			</div>
		</div>

		<form
			method="POST"
			action="?/query"
			use:enhance={() => {
				running = true;
				return async ({ update }) => {
					running = false;
					await update({ reset: false });
				};
			}}
			class="mt-3 space-y-3"
		>
			<label for="sql-inspector-input" class="sr-only">SQL Query</label>
			<textarea
				id="sql-inspector-input"
				name="sql"
				rows="3"
				bind:value={sqlInput}
				spellcheck="false"
				class="w-full rounded-xl border border-slate-300 bg-slate-950 p-3.5 font-mono text-sm text-emerald-300 focus:border-[#0066CC] focus:outline-none"
			></textarea>

			<div class="flex flex-wrap items-center justify-between gap-3">
				<p class="text-xs text-slate-500">
					{data.diagnostics.engine === 'memory'
						? data.locale === 'id'
							? 'Mode In-Memory mendukung: SELECT * FROM <nama_tabel> [LIMIT N] (maks 100).'
							: 'In-Memory mode supports: SELECT * FROM <table_name> [LIMIT N] (max 100).'
						: data.locale === 'id'
							? 'Mode PostgreSQL mendukung SELECT, EXPLAIN, SHOW dalam transaksi READ ONLY (timeout 3 detik).'
							: 'PostgreSQL mode supports SELECT, EXPLAIN, SHOW inside a READ ONLY transaction (3s timeout).'}
				</p>
				<button
					type="submit"
					disabled={running}
					class="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-[#0066CC] px-4 text-sm font-semibold text-white transition-opacity hover:opacity-95 disabled:opacity-60"
				>
					<Play class="h-4 w-4" aria-hidden="true" />
					<span>{running ? t(data.locale, 'common.loading') : data.locale === 'id' ? 'Jalankan Kueri' : 'Run Query'}</span>
				</button>
			</div>
		</form>

		{#if form && 'errorCode' in form && form.errorCode}
			<div
				role="alert"
				class="mt-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-800"
			>
				<AlertCircle class="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
				<span>{t(data.locale, `error.${form.errorCode}`)}</span>
			</div>
		{/if}

		{#if form && 'queryResult' in form && form.queryResult}
			<div class="mt-4 space-y-2">
				<div class="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
					<span class="font-semibold text-slate-900 tabular-nums">
						{form.queryResult.rowCount} {data.locale === 'id' ? 'baris dikembalikan' : 'rows returned'}
						{#if form.queryResult.truncated}
							({data.locale === 'id' ? 'dibatasi maks 100' : 'capped at 100'})
						{/if}
						· <span class="font-mono">{form.queryResult.durationMs} ms</span>
					</span>
					{#if form.queryResult.rows.length > 0}
						<div class="flex items-center gap-1.5">
							<button
								type="button"
								onclick={() => downloadResult('csv')}
								class="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
							>
								<Download class="h-3.5 w-3.5" aria-hidden="true" />
								CSV
							</button>
							<button
								type="button"
								onclick={() => downloadResult('json')}
								class="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
							>
								<Download class="h-3.5 w-3.5" aria-hidden="true" />
								JSON
							</button>
						</div>
					{/if}
				</div>

				{#if form.queryResult.rows.length === 0}
					<p class="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600">
						{data.locale === 'id' ? 'Kueri berhasil dijalankan tanpa baris hasil.' : 'Query returned 0 rows.'}
					</p>
				{:else}
					<div class="overflow-x-auto rounded-xl border border-slate-200">
						<table class="w-full border-collapse text-left font-mono text-xs">
							<thead class="bg-slate-50 text-slate-600">
								<tr>
									{#each form.queryResult.columns as col (col)}
										<th class="border-b border-slate-200 px-3 py-2 font-semibold whitespace-nowrap">{col}</th>
									{/each}
								</tr>
							</thead>
							<tbody class="divide-y divide-slate-100 text-slate-800">
								{#each form.queryResult.rows as row, idx (idx)}
									<tr class="hover:bg-slate-50/70">
										{#each form.queryResult.columns as col (col)}
											<td class="max-w-[260px] truncate px-3 py-2 whitespace-nowrap" title={formatCell(row[col])}>
												{formatCell(row[col])}
											</td>
										{/each}
									</tr>
								{/each}
							</tbody>
						</table>
					</div>
				{/if}
			</div>
		{/if}
	</section>

	<!-- Live DB Activity (pg_stat_activity) -->
	<section class="rounded-2xl border border-slate-200 bg-white p-5">
		<h2 class="flex items-center gap-2 text-base font-bold text-slate-900">
			<Activity class="h-4 w-4 text-[#0066CC]" aria-hidden="true" />
			{data.locale === 'id' ? 'Koneksi & Aktivitas Database (pg_stat_activity)' : 'Database Connections & Activity (pg_stat_activity)'}
		</h2>
		{#if data.activity.engine === 'memory'}
			<p class="mt-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs leading-relaxed text-slate-600">
				{data.locale === 'id'
					? 'Aplikasi sedang berjalan dalam mode penyimpanan In-Memory (tanpa koneksi PostgreSQL eksternal). Saat beralih ke DATA_SOURCE=postgres, tabel ini menampilkan sesi client backend langsung dari pg_stat_activity beserta wait_event dan durasi eksekusi.'
					: 'Running in In-Memory storage mode (no external PostgreSQL connection). When DATA_SOURCE=postgres is active, this table displays live client backend sessions from pg_stat_activity with wait_event and duration.'}
			</p>
		{:else if data.activity.connections.length === 0}
			<p class="mt-3 text-sm text-slate-500">
				{data.locale === 'id' ? 'Tidak ada koneksi klien aktif.' : 'No active client connections.'}
			</p>
		{:else}
			<div class="mt-3 overflow-x-auto">
				<table class="w-full min-w-[600px] border-collapse text-left font-mono text-xs">
					<thead>
						<tr class="border-b border-slate-200 text-slate-500">
							<th class="py-2 pr-3 font-semibold">PID</th>
							<th class="py-2 pr-3 font-semibold">User</th>
							<th class="py-2 pr-3 font-semibold">State</th>
							<th class="py-2 pr-3 font-semibold">Wait Event</th>
							<th class="py-2 pr-3 text-right font-semibold">Duration</th>
							<th class="py-2 font-semibold">Query</th>
						</tr>
					</thead>
					<tbody class="divide-y divide-slate-100">
						{#each data.activity.connections as c (c.pid)}
							<tr>
								<td class="py-2 pr-3 tabular-nums">{c.pid}</td>
								<td class="py-2 pr-3">{c.usename}</td>
								<td class="py-2 pr-3 font-semibold">{c.state}</td>
								<td class="py-2 pr-3 text-slate-600">
									{c.waitEventType ? `${c.waitEventType}:${c.waitEvent ?? ''}` : '-'}
								</td>
								<td class="py-2 pr-3 text-right tabular-nums">{c.durationMs} ms</td>
								<td class="max-w-[260px] truncate py-2 text-slate-700" title={c.queryPreview}>{c.queryPreview}</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		{/if}
	</section>

	<!-- Live Table Statistics -->
	<section class="rounded-2xl border border-slate-200 bg-white p-5">
		<h2 class="text-base font-bold text-slate-900">
			{data.locale === 'id' ? 'Statistik Tabel Database' : 'Database Table Statistics'}
		</h2>
		<div class="mt-3 overflow-x-auto">
			<table class="w-full min-w-[420px] border-collapse text-left text-sm">
				<thead>
					<tr class="border-b border-slate-200 text-xs text-slate-500">
						<th class="py-2 pr-4 font-semibold">{data.locale === 'id' ? 'Nama Tabel' : 'Table Name'}</th>
						<th class="py-2 pr-4 text-right font-semibold">{data.locale === 'id' ? 'Jumlah Baris' : 'Row Count'}</th>
						<th class="py-2 text-right font-semibold">{data.locale === 'id' ? 'Ukuran' : 'Size'}</th>
						<th class="py-2 pl-4 text-right font-semibold">{data.locale === 'id' ? 'Aksi' : 'Action'}</th>
					</tr>
				</thead>
				<tbody class="divide-y divide-slate-100">
					{#each data.diagnostics.tables as tbl (tbl.tableName)}
						<tr>
							<td class="py-2.5 pr-4 font-mono text-xs font-semibold text-slate-900">{tbl.tableName}</td>
							<td class="py-2.5 pr-4 text-right font-semibold text-slate-800 tabular-nums">
								{tbl.rowCount.toLocaleString('id-ID')}
							</td>
							<td class="py-2.5 text-right font-mono text-xs text-slate-600 tabular-nums">
								{tbl.totalBytes != null ? `${(tbl.totalBytes / 1024).toFixed(1)} KB` : 'in-memory'}
							</td>
							<td class="py-2.5 pl-4 text-right">
								<button
									type="button"
									onclick={() => (sqlInput = `SELECT * FROM ${tbl.tableName} LIMIT 25`)}
									class="text-xs font-semibold text-[#0066CC] hover:underline"
								>
									{data.locale === 'id' ? 'Inspeksi' : 'Inspect'}
								</button>
							</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	</section>
</SuperAdminShell>

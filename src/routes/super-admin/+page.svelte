<!-- Copyright (C) 2026 Transport Reservation Contributors -->
<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->

<script lang="ts">
	import { enhance } from '$app/forms';
	import {
		Activity,
		CheckCircle2,
		Cpu,
		Database,
		FileText,
		RefreshCw,
		Server,
		Terminal,
		Users
	} from '@lucide/svelte';
	import SuperAdminShell from '#lib/components/super-admin/SuperAdminShell.svelte';
	import { t } from '#lib/i18n/index.ts';

	let { data, form } = $props();
	let runningSweeper = $state(false);

	function fmtMb(bytes: number): string {
		return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
	}

	function fmtUptime(seconds: number): string {
		const h = Math.floor(seconds / 3600);
		const m = Math.floor((seconds % 3600) / 60);
		const s = seconds % 60;
		if (h > 0) return `${h}j ${m}m ${s}d`;
		if (m > 0) return `${m}m ${s}d`;
		return `${s}d`;
	}

	const heapPct = $derived(
		data.telemetry.memory.heapTotalBytes > 0
			? Math.round((data.telemetry.memory.heapUsedBytes / data.telemetry.memory.heapTotalBytes) * 100)
			: 0
	);
</script>

<svelte:head>
	<title>{t(data.locale, 'superAdmin.overviewTitle')} — {t(data.locale, 'app.name')}</title>
</svelte:head>

<SuperAdminShell
	locale={data.locale}
	activePath="/super-admin"
	title={t(data.locale, 'superAdmin.overviewTitle')}
	subtitle={t(data.locale, 'superAdmin.overviewSubtitle')}
>
	{#snippet headerAction()}
		<form
			method="POST"
			action="?/runSweeper"
			use:enhance={() => {
				runningSweeper = true;
				return async ({ update }) => {
					runningSweeper = false;
					await update();
				};
			}}
		>
			<button
				type="submit"
				disabled={runningSweeper}
				class="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-[#0066CC] px-4 text-sm font-semibold text-white transition-opacity hover:opacity-95 disabled:opacity-60"
			>
				<RefreshCw class="h-4 w-4 {runningSweeper ? 'animate-spin' : ''}" aria-hidden="true" />
				<span>
					{runningSweeper
						? t(data.locale, 'common.loading')
						: data.locale === 'id'
							? 'Jalankan Sweeper Sekarang'
							: 'Run Sweeper Now'}
				</span>
			</button>
		</form>
	{/snippet}

	{#if form?.sweptCount !== undefined}
		<div
			role="status"
			class="flex items-center gap-2.5 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900"
		>
			<CheckCircle2 class="h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
			<span>
				{data.locale === 'id'
					? `Sweeper selesai dieksekusi: ${form.sweptCount} item kedaluwarsa (hold kursi / sesi CS) dibersihkan.`
					: `Sweeper executed: ${form.sweptCount} expired items (seat holds / CS sessions) cleaned up.`}
			</span>
		</div>
	{/if}

	<!-- 4 Primary System KPIs -->
	<div class="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
		<div class="rounded-2xl border border-slate-200 bg-white p-4">
			<div class="flex items-center justify-between text-xs font-semibold text-slate-500">
				<span>{data.locale === 'id' ? 'Runtime & Uptime' : 'Runtime & Uptime'}</span>
				<Server class="h-4 w-4 text-[#0066CC]" aria-hidden="true" />
			</div>
			<p class="mt-2 text-2xl font-bold tracking-tight text-slate-900 tabular-nums">
				{fmtUptime(data.telemetry.uptimeSeconds)}
			</p>
			<p class="mt-1 text-xs text-slate-600 tabular-nums">
				{data.telemetry.nodeVersion} · {data.appVersion}
			</p>
		</div>

		<div class="rounded-2xl border border-slate-200 bg-white p-4">
			<div class="flex items-center justify-between text-xs font-semibold text-slate-500">
				<span>{data.locale === 'id' ? 'Memori Heap / RSS' : 'Heap / RSS Memory'}</span>
				<Cpu class="h-4 w-4 text-[#0066CC]" aria-hidden="true" />
			</div>
			<p class="mt-2 text-2xl font-bold tracking-tight text-slate-900 tabular-nums">
				{fmtMb(data.telemetry.memory.heapUsedBytes)}
			</p>
			<p class="mt-1 text-xs text-slate-600 tabular-nums">
				{heapPct}% heap · RSS {fmtMb(data.telemetry.memory.rssBytes)}
			</p>
		</div>

		<div class="rounded-2xl border border-slate-200 bg-white p-4">
			<div class="flex items-center justify-between text-xs font-semibold text-slate-500">
				<span>{data.locale === 'id' ? 'Trafik HTTP (60 dtk)' : 'HTTP Traffic (60s)'}</span>
				<Activity class="h-4 w-4 text-[#0066CC]" aria-hidden="true" />
			</div>
			<p class="mt-2 text-2xl font-bold tracking-tight text-slate-900 tabular-nums">
				{data.telemetry.http.rpsLast60s} req/s
			</p>
			<p class="mt-1 text-xs text-slate-600 tabular-nums">
				p95 {data.telemetry.http.latencyMs.p95} ms · {data.telemetry.http.totalRequests} total
			</p>
		</div>

		<div class="rounded-2xl border border-slate-200 bg-white p-4">
			<div class="flex items-center justify-between text-xs font-semibold text-slate-500">
				<span>{data.locale === 'id' ? 'Sesi Aktif & SSE' : 'Active Sessions & SSE'}</span>
				<Users class="h-4 w-4 text-[#0066CC]" aria-hidden="true" />
			</div>
			<p class="mt-2 text-2xl font-bold tracking-tight text-slate-900 tabular-nums">
				{data.activeSessionCount}
			</p>
			<p class="mt-1 text-xs text-slate-600 tabular-nums">
				{data.activeSupportSse} {data.locale === 'id' ? 'koneksi SSE CS aktif' : 'active CS SSE streams'}
			</p>
		</div>
	</div>

	<!-- Infrastructure Status + Quick Links -->
	<div class="grid grid-cols-1 gap-5 lg:grid-cols-12">
		<section class="rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-7">
			<div class="flex items-center justify-between gap-2">
				<h2 class="text-base font-bold text-slate-900">
					{data.locale === 'id' ? 'Status Mesin Penyimpanan & Event Loop' : 'Storage Engine & Event Loop'}
				</h2>
				<span
					class="inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold {data.dbDiag.clusterHealth.ok
						? 'bg-emerald-50 text-emerald-800'
						: 'bg-amber-50 text-amber-800'}"
				>
					{data.dbDiag.clusterHealth.ok ? 'OK' : 'DEGRADED'} · {data.dbDiag.clusterHealth.mode}
				</span>
			</div>

			<dl class="mt-4 divide-y divide-slate-100 text-sm">
				<div class="flex items-center justify-between py-2.5">
					<dt class="text-slate-600">{data.locale === 'id' ? 'Engine Penyimpanan' : 'Storage Engine'}</dt>
					<dd class="font-mono font-semibold text-slate-900">{data.dbDiag.engine}</dd>
				</div>
				<div class="flex items-center justify-between py-2.5">
					<dt class="text-slate-600">{data.locale === 'id' ? 'Total Baris Tabel' : 'Total Table Rows'}</dt>
					<dd class="font-semibold text-slate-900 tabular-nums">
						{data.dbDiag.totalRows.toLocaleString('id-ID')} ({data.dbDiag.tables.length} tabel)
					</dd>
				</div>
				<div class="flex items-center justify-between py-2.5">
					<dt class="text-slate-600">Event Loop Lag (p95 / max)</dt>
					<dd class="font-semibold text-slate-900 tabular-nums">
						{data.telemetry.eventLoopLagMs.p95} ms / {data.telemetry.eventLoopLagMs.max} ms
					</dd>
				</div>
				<div class="flex items-center justify-between py-2.5">
					<dt class="text-slate-600">{data.locale === 'id' ? 'Lingkungan & Zona Waktu' : 'Environment & Timezone'}</dt>
					<dd class="font-mono text-xs font-semibold text-slate-900">
						{data.nodeEnv} · {data.timezone}
					</dd>
				</div>
			</dl>
		</section>

		<section class="rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-5">
			<h2 class="text-base font-bold text-slate-900">
				{data.locale === 'id' ? 'Akses Cepat Modul Akar' : 'Root Module Shortcuts'}
			</h2>
			<div class="mt-3 space-y-2">
				<a
					href="/super-admin/database"
					class="flex items-center justify-between rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-semibold text-slate-800 no-underline transition-colors hover:border-[#0066CC]/40 hover:bg-[#EFF6FF]/60"
				>
					<span class="flex items-center gap-2.5">
						<Database class="h-4 w-4 text-[#0066CC]" aria-hidden="true" />
						{data.locale === 'id' ? 'Inspektor Database & SQL Read-Only' : 'Database & Read-Only SQL Inspector'}
					</span>
					<span class="text-xs text-[#0066CC]">→</span>
				</a>
				<a
					href="/super-admin/traffic"
					class="flex items-center justify-between rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-semibold text-slate-800 no-underline transition-colors hover:border-[#0066CC]/40 hover:bg-[#EFF6FF]/60"
				>
					<span class="flex items-center gap-2.5">
						<Activity class="h-4 w-4 text-[#0066CC]" aria-hidden="true" />
						{data.locale === 'id' ? 'Monitor Trafik HTTP Live' : 'Live HTTP Traffic Monitor'}
					</span>
					<span class="text-xs text-[#0066CC]">→</span>
				</a>
				<a
					href="/super-admin/shell"
					class="flex items-center justify-between rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-semibold text-slate-800 no-underline transition-colors hover:border-[#0066CC]/40 hover:bg-[#EFF6FF]/60"
				>
					<span class="flex items-center gap-2.5">
						<Terminal class="h-4 w-4 text-[#0066CC]" aria-hidden="true" />
						{data.locale === 'id' ? 'Buka Safe Diagnostic Shell' : 'Open Safe Diagnostic Shell'}
					</span>
					<span class="text-xs text-[#0066CC]">→</span>
				</a>
				<a
					href="/super-admin/access"
					class="flex items-center justify-between rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-semibold text-slate-800 no-underline transition-colors hover:border-[#0066CC]/40 hover:bg-[#EFF6FF]/60"
				>
					<span class="flex items-center gap-2.5">
						<Users class="h-4 w-4 text-[#0066CC]" aria-hidden="true" />
						{data.locale === 'id' ? 'Kelola Peran & Cabut Sesi Global' : 'Manage Roles & Revoke Sessions'}
					</span>
					<span class="text-xs text-[#0066CC]">→</span>
				</a>
			</div>
		</section>
	</div>

	<!-- Recent Security Audit Events -->
	<section class="rounded-2xl border border-slate-200 bg-white p-5">
		<div class="flex items-center justify-between gap-2">
			<h2 class="flex items-center gap-2 text-base font-bold text-slate-900">
				<FileText class="h-4 w-4 text-[#0066CC]" aria-hidden="true" />
				{data.locale === 'id' ? 'Aktivitas Audit Terbaru' : 'Latest Audit Events'}
			</h2>
			<a href="/super-admin/audit" class="text-xs font-semibold text-[#0066CC] no-underline hover:underline">
				{data.locale === 'id' ? 'Lihat Semua →' : 'View All →'}
			</a>
		</div>

		{#if data.recentAudit.length === 0}
			<p class="mt-3 text-sm text-slate-500">
				{data.locale === 'id' ? 'Belum ada catatan audit sistem.' : 'No system audit entries yet.'}
			</p>
		{:else}
			<div class="mt-3 overflow-x-auto">
				<table class="w-full min-w-[540px] border-collapse text-left text-xs">
					<thead>
						<tr class="border-b border-slate-200 text-slate-500">
							<th class="py-2 pr-3 font-semibold">{data.locale === 'id' ? 'Waktu' : 'Timestamp'}</th>
							<th class="py-2 pr-3 font-semibold">{data.locale === 'id' ? 'Aksi' : 'Action'}</th>
							<th class="py-2 font-semibold">{data.locale === 'id' ? 'Entitas' : 'Entity'}</th>
						</tr>
					</thead>
					<tbody class="divide-y divide-slate-100 text-slate-800">
						{#each data.recentAudit as log (log.id)}
							<tr>
								<td class="py-2.5 pr-3 font-mono text-[11px] text-slate-600 tabular-nums">
									{new Date(log.createdAt).toLocaleString(data.locale === 'id' ? 'id-ID' : 'en-US')}
								</td>
								<td class="py-2.5 pr-3 font-mono font-semibold text-slate-900">{log.action}</td>
								<td class="py-2.5 font-mono text-slate-600">{log.entityType}:{log.entityId}</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		{/if}
	</section>
</SuperAdminShell>

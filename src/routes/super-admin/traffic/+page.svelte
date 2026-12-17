<!-- Copyright (C) 2026 Transport Reservation Contributors -->
<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->

<script lang="ts">
	import { enhance } from '$app/forms';
	import { onDestroy, onMount } from 'svelte';
	import { Activity, Pause, Play, RefreshCw, RotateCcw } from '@lucide/svelte';
	import SuperAdminShell from '#lib/components/super-admin/SuperAdminShell.svelte';
	import { t } from '#lib/i18n/index.ts';

	let { data } = $props();
	let polledTelemetry = $state<typeof data.initialTelemetry | null>(null);
	let polledActiveSse = $state<number | null>(null);
	const telemetry = $derived(polledTelemetry ?? data.initialTelemetry);
	const activeSse = $derived(polledActiveSse ?? data.initialActiveSse);
	let autoRefresh = $state(true);
	let refreshing = $state(false);
	let onlyErrors = $state(false);
	let lastUpdated = $state(new Date().toISOString());
	let timer: ReturnType<typeof setInterval> | null = null;

	const filteredRecentRequests = $derived(
		onlyErrors
			? telemetry.http.recentRequests.filter((r) => r.status >= 400)
			: telemetry.http.recentRequests
	);

	async function pollTelemetry() {
		if (refreshing) return;
		refreshing = true;
		try {
			const res = await fetch('/api/super-admin/telemetry', { cache: 'no-store' });
			if (res.ok) {
				const json = await res.json();
				if (json.telemetry) polledTelemetry = json.telemetry;
				if (typeof json.activeSupportSse === 'number') polledActiveSse = json.activeSupportSse;
				lastUpdated = json.generatedAt ?? new Date().toISOString();
			}
		} catch {
			// Ignore transient poll errors; next tick will retry
		} finally {
			refreshing = false;
		}
	}

	onMount(() => {
		timer = setInterval(() => {
			if (autoRefresh) void pollTelemetry();
		}, 5000);
	});

	onDestroy(() => {
		if (timer) clearInterval(timer);
	});

	function statusBadgeClass(code: number): string {
		if (code >= 500) return 'bg-rose-100 text-rose-800';
		if (code >= 400) return 'bg-amber-100 text-amber-800';
		if (code >= 300) return 'bg-sky-100 text-sky-800';
		return 'bg-emerald-100 text-emerald-800';
	}
</script>

<svelte:head>
	<title>{t(data.locale, 'superAdmin.trafficTitle')} — {t(data.locale, 'app.name')}</title>
</svelte:head>

<SuperAdminShell
	locale={data.locale}
	activePath="/super-admin/traffic"
	title={t(data.locale, 'superAdmin.trafficTitle')}
	subtitle={t(data.locale, 'superAdmin.trafficSubtitle')}
>
	{#snippet headerAction()}
		<button
			type="button"
			onclick={() => (autoRefresh = !autoRefresh)}
			class="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-50"
		>
			{#if autoRefresh}
				<Pause class="h-4 w-4 text-[#0066CC]" aria-hidden="true" />
				<span>{data.locale === 'id' ? 'Jeda Live (5 dtk)' : 'Pause Live (5s)'}</span>
			{:else}
				<Play class="h-4 w-4 text-emerald-700" aria-hidden="true" />
				<span>{data.locale === 'id' ? 'Lanjutkan Live' : 'Resume Live'}</span>
			{/if}
		</button>
		<button
			type="button"
			onclick={() => void pollTelemetry()}
			disabled={refreshing}
			class="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#0066CC] px-3.5 text-sm font-semibold text-white transition-opacity hover:opacity-95 disabled:opacity-60"
		>
			<RefreshCw class="h-4 w-4 {refreshing ? 'animate-spin' : ''}" aria-hidden="true" />
			<span>{data.locale === 'id' ? 'Segarkan' : 'Refresh'}</span>
		</button>
		<form
			method="POST"
			action="?/resetTelemetry"
			use:enhance={() => {
				return async ({ update }) => {
					polledTelemetry = null;
					await update();
				};
			}}
		>
			<button
				type="submit"
				class="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-700 hover:bg-slate-50"
			>
				<RotateCcw class="h-4 w-4" aria-hidden="true" />
				<span>{data.locale === 'id' ? 'Reset Counter' : 'Reset'}</span>
			</button>
		</form>
	{/snippet}

	<!-- Latency & Throughput KPIs -->
	<div class="grid grid-cols-2 gap-4 lg:grid-cols-4">
		<div class="rounded-2xl border border-slate-200 bg-white p-4">
			<p class="text-xs font-semibold text-slate-500">
				{data.locale === 'id' ? 'Throughput (60 dtk)' : 'Throughput (60s)'}
			</p>
			<p class="mt-1.5 text-2xl font-bold text-slate-900 tabular-nums">
				{telemetry.http.rpsLast60s} <span class="text-sm font-medium text-slate-500">req/s</span>
			</p>
			<p class="mt-1 text-xs text-slate-600 tabular-nums">
				{telemetry.http.requestsLast60s} req / 60s · {telemetry.http.totalRequests} total
			</p>
		</div>

		<div class="rounded-2xl border border-slate-200 bg-white p-4">
			<p class="text-xs font-semibold text-slate-500">
				{data.locale === 'id' ? 'Latensi p50 / p95' : 'p50 / p95 Latency'}
			</p>
			<p class="mt-1.5 text-2xl font-bold text-slate-900 tabular-nums">
				{telemetry.http.latencyMs.p50} / {telemetry.http.latencyMs.p95}
				<span class="text-sm font-medium text-slate-500">ms</span>
			</p>
			<p class="mt-1 text-xs text-slate-600 tabular-nums">
				avg {telemetry.http.latencyMs.avg} ms · p99 {telemetry.http.latencyMs.p99} ms
			</p>
		</div>

		<div class="rounded-2xl border border-slate-200 bg-white p-4">
			<p class="text-xs font-semibold text-slate-500">
				{data.locale === 'id' ? 'Distribusi Status' : 'Status Distribution'}
			</p>
			<div class="mt-2 flex flex-wrap gap-1.5 font-mono text-xs font-semibold tabular-nums">
				<span class="rounded-md bg-emerald-50 px-2 py-0.5 text-emerald-800">2xx: {telemetry.http.status2xx}</span>
				<span class="rounded-md bg-sky-50 px-2 py-0.5 text-sky-800">3xx: {telemetry.http.status3xx}</span>
				<span class="rounded-md bg-amber-50 px-2 py-0.5 text-amber-800">4xx: {telemetry.http.status4xx}</span>
				<span class="rounded-md bg-rose-50 px-2 py-0.5 text-rose-800">5xx: {telemetry.http.status5xx}</span>
			</div>
		</div>

		<div class="rounded-2xl border border-slate-200 bg-white p-4">
			<p class="text-xs font-semibold text-slate-500">Event Loop & SSE</p>
			<p class="mt-1.5 text-2xl font-bold text-slate-900 tabular-nums">
				{telemetry.eventLoopLagMs.p95} <span class="text-sm font-medium text-slate-500">ms</span>
			</p>
			<p class="mt-1 text-xs text-slate-600 tabular-nums">
				SSE aktif: {activeSse} · sync {new Date(lastUpdated).toLocaleTimeString(data.locale === 'id' ? 'id-ID' : 'en-US')}
			</p>
		</div>
	</div>

	<!-- Top Routes -->
	<section class="rounded-2xl border border-slate-200 bg-white p-5">
		<h2 class="flex items-center gap-2 text-base font-bold text-slate-900">
			<Activity class="h-4 w-4 text-[#0066CC]" aria-hidden="true" />
			{data.locale === 'id' ? '10 Rute Tersibuk (Dinormalisasi)' : 'Top 10 Busiest Routes (Normalized)'}
		</h2>

		{#if telemetry.http.topRoutes.length === 0}
			<p class="mt-3 text-sm text-slate-500">
				{data.locale === 'id' ? 'Belum ada sampel trafik terekam.' : 'No traffic samples recorded yet.'}
			</p>
		{:else}
			<div class="mt-3 overflow-x-auto">
				<table class="w-full min-w-[520px] border-collapse text-left text-sm">
					<thead>
						<tr class="border-b border-slate-200 text-xs text-slate-500">
							<th class="py-2 pr-3 font-semibold">{data.locale === 'id' ? 'Rute' : 'Route'}</th>
							<th class="py-2 pr-3 text-right font-semibold">{data.locale === 'id' ? 'Permintaan' : 'Requests'}</th>
							<th class="py-2 pr-3 text-right font-semibold">{data.locale === 'id' ? 'Rata-rata' : 'Avg'}</th>
							<th class="py-2 pr-3 text-right font-semibold">p95</th>
							<th class="py-2 text-right font-semibold">4xx/5xx</th>
						</tr>
					</thead>
					<tbody class="divide-y divide-slate-100">
						{#each telemetry.http.topRoutes as r (r.route)}
							<tr>
								<td class="py-2.5 pr-3 font-mono text-xs font-semibold text-slate-900">{r.route}</td>
								<td class="py-2.5 pr-3 text-right font-semibold text-slate-800 tabular-nums">{r.count}</td>
								<td class="py-2.5 pr-3 text-right font-mono text-xs text-slate-700 tabular-nums">{r.avgMs} ms</td>
								<td class="py-2.5 pr-3 text-right font-mono text-xs text-slate-700 tabular-nums">{r.p95Ms} ms</td>
								<td class="py-2.5 text-right font-mono text-xs tabular-nums {r.errors > 0 ? 'font-bold text-rose-700' : 'text-slate-500'}">
									{r.errors}
								</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		{/if}
	</section>

	<!-- Recent Requests Feed -->
	<section class="rounded-2xl border border-slate-200 bg-white p-5">
		<div class="flex flex-wrap items-center justify-between gap-2">
			<h2 class="text-base font-bold text-slate-900">
				{data.locale === 'id' ? '30 Permintaan HTTP Terbaru (Tanpa PII)' : '30 Most Recent HTTP Requests (Zero PII)'}
			</h2>
			<label class="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-700">
				<input type="checkbox" bind:checked={onlyErrors} class="h-4 w-4 rounded border-slate-300 text-[#0066CC]" />
				<span>{data.locale === 'id' ? 'Hanya Error (4xx / 5xx)' : 'Errors Only (4xx / 5xx)'}</span>
			</label>
		</div>
		<div class="mt-3 overflow-x-auto">
			<table class="w-full min-w-[540px] border-collapse text-left text-xs">
				<thead>
					<tr class="border-b border-slate-200 text-slate-500">
						<th class="py-2 pr-3 font-semibold">{data.locale === 'id' ? 'Waktu' : 'Time'}</th>
						<th class="py-2 pr-3 font-semibold">Method</th>
						<th class="py-2 pr-3 font-semibold">{data.locale === 'id' ? 'Rute' : 'Route'}</th>
						<th class="py-2 pr-3 font-semibold">Status</th>
						<th class="py-2 text-right font-semibold">{data.locale === 'id' ? 'Durasi' : 'Duration'}</th>
					</tr>
				</thead>
				<tbody class="divide-y divide-slate-100 font-mono">
					{#if filteredRecentRequests.length === 0}
						<tr>
							<td colspan="5" class="py-4 text-center font-sans text-slate-500">
								{onlyErrors
									? data.locale === 'id'
										? 'Tidak ada permintaan 4xx/5xx dalam 30 sampel terbaru.'
										: 'No 4xx/5xx requests in the latest 30 samples.'
									: data.locale === 'id'
										? 'Belum ada permintaan terekam.'
										: 'No requests recorded yet.'}
							</td>
						</tr>
					{:else}
						{#each filteredRecentRequests as req, i (`${req.timestamp}-${i}`)}
							<tr>
								<td class="py-2 pr-3 text-slate-500 tabular-nums">
									{new Date(req.timestamp).toLocaleTimeString(data.locale === 'id' ? 'id-ID' : 'en-US')}
								</td>
								<td class="py-2 pr-3 font-bold text-slate-800">{req.method}</td>
								<td class="py-2 pr-3 text-slate-900">{req.route}</td>
								<td class="py-2 pr-3">
									<span class="rounded-md px-1.5 py-0.5 font-semibold {statusBadgeClass(req.status)}">
										{req.status}
									</span>
								</td>
								<td class="py-2 text-right text-slate-700 tabular-nums">{req.durationMs} ms</td>
							</tr>
						{/each}
					{/if}
				</tbody>
			</table>
		</div>
	</section>
</SuperAdminShell>

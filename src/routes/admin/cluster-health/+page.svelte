<!-- Copyright (C) 2026 Transport Reservation Contributors -->
<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->

<script lang="ts">
	import { enhance } from '$app/forms';
	import { Button } from 'konsta/svelte';
	import { Activity, AlertCircle, CheckCircle2, RefreshCw } from '@lucide/svelte';
	import { t } from '#lib/i18n/index.ts';
	import AdminShell from '#lib/components/admin/AdminShell.svelte';

	let { data, form } = $props();
	let probing = $state(false);
</script>

<svelte:head>
	<title>{data.locale === 'id' ? 'Kesehatan Klaster HA' : 'HA Cluster Health'} — {t(data.locale, 'app.name')}</title>
</svelte:head>

<AdminShell
	locale={data.locale}
	activePath="/admin/cluster-health"
	title={data.locale === 'id' ? 'Status Klaster PostgreSQL HA & Versi' : 'PostgreSQL HA Cluster & Version'}
	subtitle={data.locale === 'id'
		? `Driver: ${data.storageDriver.toUpperCase()} · Mode: ${data.health.mode} · Versi: ${data.appVersion}`
		: `Driver: ${data.storageDriver.toUpperCase()} · Mode: ${data.health.mode} · Version: ${data.appVersion}`}
>
	{#snippet headerAction()}
		{#if data.updateCheck.enabled && data.updateCheck.updateAvailable && data.updateCheck.latestVersion}
			<span class="rounded-full bg-amber-100 px-3 py-1.5 text-xs font-semibold text-amber-900">
				{data.locale === 'id'
					? `Pembaruan tersedia: ${data.updateCheck.latestVersion}`
					: `Update available: ${data.updateCheck.latestVersion}`}
			</span>
		{/if}
	{/snippet}

	{#if form?.errorCode}
		<div role="alert" class="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
			<AlertCircle class="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
			<span>{t(data.locale, `error.${form.errorCode}`)}</span>
		</div>
	{/if}

	<div class="grid gap-4 sm:grid-cols-2">
		<div class="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-2">
			<div class="flex items-center justify-between">
				<h2 class="text-sm font-bold text-slate-900">
					{data.locale === 'id' ? 'Pool Primary (Baca-Tulis)' : 'Primary Pool (Read-Write)'}
				</h2>
				<span
					class="rounded-full px-2.5 py-0.5 text-xs font-semibold {data.health.ok
						? 'bg-emerald-50 text-emerald-700'
						: 'bg-red-50 text-red-700'}"
				>
					{data.health.ok ? (data.locale === 'id' ? 'SEHAT' : 'HEALTHY') : 'DOWN'}
				</span>
			</div>
			<p class="font-mono text-xs text-slate-700">
				Node IP: <strong>{data.health.rwNodeIp ?? 'N/A (memory)'}</strong>
			</p>
			<p class="text-xs text-slate-600">
				in_recovery: <strong>{String(data.health.rwIsReplica ?? false)}</strong> ·
				latency: <strong class="tabular-nums">{data.health.latencyMs} ms</strong>
			</p>
		</div>

		<div class="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-2">
			<div class="flex items-center justify-between">
				<h2 class="text-sm font-bold text-slate-900">
					{data.locale === 'id' ? 'Pool Replika (Baca-Saja)' : 'Replica Pool (Read-Only)'}
				</h2>
				<span
					class="rounded-full px-2.5 py-0.5 text-xs font-semibold {data.health.roNodeIp
						? 'bg-emerald-50 text-emerald-700'
						: 'bg-slate-100 text-slate-700'}"
				>
					{data.health.roNodeIp
						? data.locale === 'id'
							? 'SEHAT'
							: 'HEALTHY'
						: data.locale === 'id'
							? 'FALLBACK KE PRIMARY'
							: 'FALLBACK TO PRIMARY'}
				</span>
			</div>
			<p class="font-mono text-xs text-slate-700">
				Node IP: <strong>{data.health.roNodeIp ?? 'N/A'}</strong>
			</p>
			<p class="text-xs text-slate-600">
				in_recovery: <strong>{String(data.health.roIsReplica ?? false)}</strong>
			</p>
		</div>
	</div>

	<section class="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
		<div class="flex items-center gap-2">
			<Activity class="h-5 w-5 text-[#0066CC]" aria-hidden="true" />
			<h2 class="text-base font-bold text-slate-900">
				{data.locale === 'id' ? 'Uji Tulis & Baca Live (health_probe)' : 'Live Write & Read Probe (health_probe)'}
			</h2>
		</div>
		<p class="text-xs text-slate-600">
			{data.locale === 'id'
				? 'Menulis baris probe ke node Primary untuk membuktikan jalur tulis aktif setelah failover Patroni HA.'
				: 'Writes a probe row to the Primary node to verify live read-write connectivity after Patroni HA failover.'}
		</p>

		<form
			method="POST"
			action="?/probe"
			use:enhance={() => {
				probing = true;
				return async ({ update }) => {
					probing = false;
					await update();
				};
			}}
		>
			<Button type="submit" disabled={probing} class="!h-auto min-h-[44px] py-2.5 gap-2 sm:w-auto">
				<RefreshCw class="h-4 w-4 {probing ? 'animate-spin' : ''}" aria-hidden="true" />
				<span>
					{probing
						? t(data.locale, 'common.loading')
						: data.locale === 'id'
							? 'Jalankan Uji Live Probe'
							: 'Run Live Probe'}
				</span>
			</Button>
		</form>

		{#if form?.probeResult}
			<div class="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-900 space-y-1">
				<div class="flex items-center gap-1.5 font-bold text-emerald-700">
					<CheckCircle2 class="h-4 w-4" aria-hidden="true" />
					<span>Probe OK</span>
				</div>
				<p class="font-mono">probe_id: {form.probeResult.probeId}</p>
				<p class="font-mono">rw_node_ip: {form.probeResult.rwNodeIp ?? 'memory'}</p>
				<p class="tabular-nums">latency: {form.probeResult.latencyMs} ms</p>
			</div>
		{/if}
	</section>
</AdminShell>

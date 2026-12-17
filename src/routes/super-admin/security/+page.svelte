<!-- Copyright (C) 2026 Transport Reservation Contributors -->
<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->

<script lang="ts">
	import { enhance } from '$app/forms';
	import { AlertTriangle, CheckCircle2, Flame, Lock, ShieldCheck, Trash2 } from '@lucide/svelte';
	import SuperAdminShell from '#lib/components/super-admin/SuperAdminShell.svelte';
	import { t } from '#lib/i18n/index.ts';

	let { data, form } = $props();
	let savingMaint = $state(false);
</script>

<svelte:head>
	<title>{t(data.locale, 'superAdmin.securityTitle')} — {t(data.locale, 'app.name')}</title>
</svelte:head>

<SuperAdminShell
	locale={data.locale}
	activePath="/super-admin/security"
	title={t(data.locale, 'superAdmin.securityTitle')}
	subtitle={t(data.locale, 'superAdmin.securitySubtitle')}
>
	{#if form && ('maintenanceUpdated' in form || 'bucketCleared' in form || 'allBucketsCleared' in form)}
		<div
			role="status"
			class="flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900"
		>
			<CheckCircle2 class="h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
			<span>
				{#if 'maintenanceUpdated' in form}
					{form.enabled
						? data.locale === 'id'
							? 'Maintenance Mode DIAKTIFKAN (503 untuk publik; Super Admin tetap memiliki akses penuh).'
							: 'Maintenance Mode ENABLED (503 for public; Super Admin retains full access).'
						: data.locale === 'id'
							? 'Maintenance Mode DINONAKTIFKAN. Layanan kembali terbuka normal.'
							: 'Maintenance Mode DISABLED. Public service restored.'}
				{:else if 'allBucketsCleared' in form}
					{data.locale === 'id'
						? `Seluruh bucket Rate Limiter (${form.clearedCount}) berhasil dibersihkan.`
						: `All Rate Limiter buckets (${form.clearedCount}) cleared.`}
				{:else}
					{data.locale === 'id' ? 'Bucket Rate Limiter berhasil direset.' : 'Rate Limiter bucket cleared.'}
				{/if}
			</span>
		</div>
	{/if}

	<!-- Maintenance Mode Control -->
	<section class="rounded-2xl border border-slate-200 bg-white p-5">
		<div class="flex flex-wrap items-center justify-between gap-2">
			<h2 class="flex items-center gap-2 text-base font-bold text-slate-900">
				<AlertTriangle class="h-4 w-4 text-amber-600" aria-hidden="true" />
				{data.locale === 'id' ? 'Kontrol Maintenance Mode (503)' : 'Maintenance Mode Control (503)'}
			</h2>
			<span
				class="inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold {data.maintenance.enabled
					? 'bg-amber-100 text-amber-900'
					: 'bg-emerald-50 text-emerald-800'}"
			>
				{data.maintenance.enabled
					? data.locale === 'id'
						? 'AKTIF (503)'
						: 'ACTIVE (503)'
					: data.locale === 'id'
						? 'NORMAL (ONLINE)'
						: 'NORMAL (ONLINE)'}
			</span>
		</div>

		<p class="mt-2 text-xs leading-relaxed text-slate-600">
			{data.locale === 'id'
				? 'Saat aktif, seluruh rute publik, pelanggan, staf, dan admin biasa menerima HTTP 503 Service Unavailable dengan header Retry-After: 300. Rute /super-admin, /api/health, /login, dan akun Super Admin tetap bebas diakses.'
				: 'When enabled, public, customer, staff, and operational admin traffic receives HTTP 503 Service Unavailable with Retry-After: 300. /super-admin, /api/health, /login, and Super Admin sessions bypass safely.'}
		</p>

		<form
			method="POST"
			action="?/toggleMaintenance"
			use:enhance={() => {
				savingMaint = true;
				return async ({ update }) => {
					savingMaint = false;
					await update();
				};
			}}
			class="mt-4 space-y-3"
		>
			<div class="grid grid-cols-1 gap-3 md:grid-cols-2">
				<div>
					<label for="maint-msg-id" class="mb-1 block text-xs font-semibold text-slate-700">
						{data.locale === 'id' ? 'Pesan Pemeliharaan (Bahasa Indonesia)' : 'Maintenance Message (Indonesian)'}
					</label>
					<textarea
						id="maint-msg-id"
						name="messageId"
						rows="2"
						value={data.maintenance.messageId}
						class="w-full rounded-xl border border-slate-300 p-2.5 text-sm text-slate-900 focus:border-[#0066CC]"
					></textarea>
				</div>
				<div>
					<label for="maint-msg-en" class="mb-1 block text-xs font-semibold text-slate-700">
						{data.locale === 'id' ? 'Pesan Pemeliharaan (English)' : 'Maintenance Message (English)'}
					</label>
					<textarea
						id="maint-msg-en"
						name="messageEn"
						rows="2"
						value={data.maintenance.messageEn}
						class="w-full rounded-xl border border-slate-300 p-2.5 text-sm text-slate-900 focus:border-[#0066CC]"
					></textarea>
				</div>
			</div>

			<div class="flex flex-wrap items-center justify-between gap-3">
				<span class="text-xs text-slate-500">
					{#if data.maintenance.updatedAt}
						{data.locale === 'id' ? 'Terakhir diubah' : 'Last updated'}:
						{new Date(data.maintenance.updatedAt).toLocaleString(data.locale === 'id' ? 'id-ID' : 'en-US')}
						({data.maintenance.updatedByEmail})
					{/if}
				</span>
				<input type="hidden" name="enabled" value={data.maintenance.enabled ? 'false' : 'true'} />
				<button
					type="submit"
					disabled={savingMaint}
					class="min-h-[40px] rounded-xl px-4 text-sm font-semibold text-white transition-opacity hover:opacity-95 disabled:opacity-60 {data.maintenance.enabled
						? 'bg-emerald-700'
						: 'bg-[#C2410C]'}"
				>
					{data.maintenance.enabled
						? data.locale === 'id'
							? 'Nonaktifkan Maintenance Mode'
							: 'Disable Maintenance Mode'
						: data.locale === 'id'
							? 'Aktifkan Maintenance Mode'
							: 'Enable Maintenance Mode'}
				</button>
			</div>
		</form>
	</section>

	<!-- Live Rate-Limiter Firewall -->
	<section class="rounded-2xl border border-slate-200 bg-white p-5">
		<div class="flex flex-wrap items-center justify-between gap-2">
			<div>
				<h2 class="flex items-center gap-2 text-base font-bold text-slate-900">
					<Flame class="h-4 w-4 text-[#0066CC]" aria-hidden="true" />
					{data.locale === 'id' ? 'Inspektor Rate Limiter Live' : 'Live Rate Limiter Inspector'}
				</h2>
				<p class="mt-0.5 text-xs text-slate-600 tabular-nums">
					{data.rateLimit.activeBucketCount} {data.locale === 'id' ? 'bucket aktif' : 'active buckets'} ·
					{data.rateLimit.totalBlocked} {data.locale === 'id' ? 'total permintaan diblokir (429)' : 'total blocked requests (429)'}
				</p>
			</div>

			{#if data.rateLimit.activeBucketCount > 0}
				<form method="POST" action="?/clearAllBuckets" use:enhance>
					<button
						type="submit"
						class="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 text-xs font-semibold text-rose-800 hover:bg-rose-100"
					>
						<Trash2 class="h-3.5 w-3.5" aria-hidden="true" />
						<span>{data.locale === 'id' ? 'Bersihkan Semua Bucket' : 'Clear All Buckets'}</span>
					</button>
				</form>
			{/if}
		</div>

		{#if data.rateLimit.buckets.length === 0}
			<p class="mt-4 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600">
				{data.locale === 'id'
					? 'Tidak ada bucket Rate Limiter yang aktif saat ini.'
					: 'No active Rate Limiter buckets right now.'}
			</p>
		{:else}
			<div class="mt-3 overflow-x-auto">
				<table class="w-full min-w-[560px] border-collapse text-left text-xs">
					<thead>
						<tr class="border-b border-slate-200 text-slate-500">
							<th class="py-2 pr-3 font-semibold">Bucket Key</th>
							<th class="py-2 pr-3 text-right font-semibold">Hits / Limit</th>
							<th class="py-2 pr-3 text-right font-semibold">TTL</th>
							<th class="py-2 pr-3 font-semibold">Status</th>
							<th class="py-2 text-right font-semibold">{data.locale === 'id' ? 'Aksi' : 'Action'}</th>
						</tr>
					</thead>
					<tbody class="divide-y divide-slate-100 font-mono">
						{#each data.rateLimit.buckets as b (b.key)}
							<tr>
								<td class="py-2.5 pr-3 font-semibold text-slate-900">{b.key}</td>
								<td class="py-2.5 pr-3 text-right tabular-nums">{b.hits} / {b.limit}</td>
								<td class="py-2.5 pr-3 text-right tabular-nums text-slate-600">{b.expiresInSeconds}s</td>
								<td class="py-2.5 pr-3">
									<span
										class="rounded-full px-2 py-0.5 font-sans text-[11px] font-semibold {b.isThrottled
											? 'bg-rose-100 text-rose-800'
											: 'bg-emerald-50 text-emerald-800'}"
									>
										{b.isThrottled ? 'THROTTLED (429)' : 'OK'}
									</span>
								</td>
								<td class="py-2.5 text-right">
									<form method="POST" action="?/clearBucket" use:enhance class="inline">
										<input type="hidden" name="key" value={b.key} />
										<button
											type="submit"
											class="rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-sans text-xs font-semibold text-slate-700 hover:bg-slate-50"
										>
											{data.locale === 'id' ? 'Reset' : 'Clear'}
										</button>
									</form>
								</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		{/if}
	</section>

	<!-- Active HTTP Security Headers -->
	<section class="rounded-2xl border border-slate-200 bg-white p-5">
		<h2 class="flex items-center gap-2 text-base font-bold text-slate-900">
			<Lock class="h-4 w-4 text-[#0066CC]" aria-hidden="true" />
			{data.locale === 'id' ? 'Kebijakan Header Keamanan HTTP Aktif' : 'Active HTTP Security Headers Policy'}
		</h2>
		<dl class="mt-3 divide-y divide-slate-100 text-xs">
			{#each data.securityPolicy.headers as h (h.name)}
				<div class="flex flex-col gap-1 py-2.5 sm:flex-row sm:items-center sm:justify-between">
					<dt class="flex items-center gap-1.5 font-mono font-semibold text-slate-900">
						<ShieldCheck class="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
						{h.name}
					</dt>
					<dd class="font-mono text-slate-600">{h.value}</dd>
				</div>
			{/each}
			<div class="flex flex-col gap-1 py-2.5 sm:flex-row sm:items-center sm:justify-between">
				<dt class="font-mono font-semibold text-slate-900">Session Cookie</dt>
				<dd class="font-mono text-slate-600">
					{data.securityPolicy.cookiePolicy}{data.securityPolicy.httpsOrigin ? '; Secure (HSTS active)' : ''}
				</dd>
			</div>
		</dl>
	</section>
</SuperAdminShell>

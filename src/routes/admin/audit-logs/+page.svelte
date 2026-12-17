<!-- Copyright (C) 2026 Transport Reservation Contributors -->
<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->

<script lang="ts">
	import { Button } from 'konsta/svelte';
	import { t } from '#lib/i18n/index.ts';
	import { formatZonedDateTime } from '#lib/domain/time.ts';
	import AdminShell from '#lib/components/admin/AdminShell.svelte';
	import Pagination from '#lib/components/ui/Pagination.svelte';
	import EmptyState from '#lib/components/ui/EmptyState.svelte';

	let { data } = $props();

	const quickActions = [
		{ value: '', labelId: 'Semua', labelEn: 'All' },
		{ value: 'payment.', labelId: 'Pembayaran', labelEn: 'Payments' },
		{ value: 'booking.', labelId: 'Pesanan', labelEn: 'Bookings' },
		{ value: 'trip.', labelId: 'Jadwal Trip', labelEn: 'Trips' },
		{ value: 'vehicle', labelId: 'Armada/Kursi', labelEn: 'Fleet/Seats' },
		{ value: 'user.', labelId: 'Pengguna', labelEn: 'Users' },
		{ value: 'settings.', labelId: 'Pengaturan', labelEn: 'Settings' }
	];
</script>

<svelte:head>
	<title>{data.locale === 'id' ? 'Log Audit' : 'Audit Logs'} — {t(data.locale, 'app.name')}</title>
</svelte:head>

<AdminShell
	locale={data.locale}
	activePath="/admin/audit-logs"
	title={data.locale === 'id' ? 'Log Audit Aktivitas' : 'Activity Audit Logs'}
	subtitle={data.locale === 'id'
		? 'Riwayat kronologis setiap perubahan master data, verifikasi transfer, pembatalan, dan keamanan akun.'
		: 'Chronological record of master data changes, payment verifications, cancellations, and account actions.'}
>
	<div class="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
		<form method="GET" class="flex flex-wrap gap-2">
			<label for="audit-action" class="sr-only">{data.locale === 'id' ? 'Filter aksi' : 'Filter action'}</label>
			<input
				id="audit-action"
				name="action"
				type="text"
				value={data.action}
				placeholder={data.locale === 'id' ? 'Cari kode aksi (mis. payment.verified, vehicle.created)...' : 'Filter action (e.g. payment.verified, vehicle.created)...'}
				class="min-h-[44px] flex-1 rounded-xl border border-slate-300 px-3 text-sm focus:border-[#0066CC] focus:outline-none"
			/>
			<Button type="submit" class="!h-auto min-h-[44px] py-2.5 sm:w-auto">
				{data.locale === 'id' ? 'Filter' : 'Filter'}
			</Button>
		</form>

		<div class="flex flex-wrap gap-1.5">
			{#each quickActions as chip (chip.value)}
				{@const active = data.action === chip.value}
				<a
					href={chip.value ? `/admin/audit-logs?action=${encodeURIComponent(chip.value)}` : '/admin/audit-logs'}
					data-sveltekit-noscroll
					class="inline-flex min-h-[34px] items-center rounded-full border px-3 text-xs font-semibold no-underline transition-colors {active
						? 'border-[#0066CC] bg-[#0066CC] text-white'
						: 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'}"
				>
					{data.locale === 'id' ? chip.labelId : chip.labelEn}
				</a>
			{/each}
		</div>
	</div>

	{#if data.logs.items.length === 0}
		<EmptyState message={data.locale === 'id' ? 'Tidak ada catatan log audit yang cocok.' : 'No matching audit log entries found.'} />
	{:else}
		<div class="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white shadow-xs">
			{#each data.logs.items as log (log.id)}
				<div class="p-4 text-sm space-y-1.5">
					<div class="flex flex-wrap items-center justify-between gap-2">
						<span class="font-mono text-xs font-bold text-[#0066CC]">{log.action}</span>
						<span class="tabular-nums text-xs text-slate-600">
							{formatZonedDateTime(log.createdAt, data.timeZone, data.locale)}
						</span>
					</div>
					<p class="text-xs text-slate-600">
						{log.entityType} · <span class="font-mono text-slate-800">{log.entityId}</span>
					</p>
					{#if Object.keys(log.metadata).length > 0}
						<div class="flex flex-wrap gap-1.5 pt-1">
							{#each Object.entries(log.metadata) as [k, v] (k)}
								<span class="rounded-lg bg-slate-100 px-2 py-0.5 font-mono text-[11px] text-slate-700">
									{k}: <strong>{typeof v === 'object' ? JSON.stringify(v) : String(v)}</strong>
								</span>
							{/each}
						</div>
					{/if}
				</div>
			{/each}
		</div>
	{/if}

	<Pagination
		page={data.logs.page}
		totalPages={data.logs.totalPages}
		basePath="/admin/audit-logs"
		query={{ action: data.action || undefined }}
		locale={data.locale}
	/>
</AdminShell>

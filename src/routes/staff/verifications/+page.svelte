<!-- Copyright (C) 2026 Transport Reservation Contributors -->
<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->

<script lang="ts">
	import { ArrowRight, Search } from '@lucide/svelte';
	import { t } from '#lib/i18n/index.ts';
	import { formatIdr } from '#lib/domain/pricing.ts';
	import { formatZonedDateTime } from '#lib/domain/time.ts';
	import StaffShell from '#lib/components/staff/StaffShell.svelte';
	import CopyCodeButton from '#lib/components/ui/CopyCodeButton.svelte';
	import EmptyState from '#lib/components/ui/EmptyState.svelte';
	import TransportModeLabel from '#lib/components/ui/TransportModeLabel.svelte';

	let { data } = $props();
	let searchQuery = $state('');

	const filteredQueue = $derived.by(() => {
		const q = searchQuery.trim().toLowerCase();
		if (!q) return data.queue;
		return data.queue.filter(
			(item) =>
				item.booking.bookingCode.toLowerCase().includes(q) ||
				item.booking.contactName.toLowerCase().includes(q) ||
				item.booking.contactPhone.toLowerCase().includes(q) ||
				item.trip.originStation.code.toLowerCase().includes(q) ||
				item.trip.destinationStation.code.toLowerCase().includes(q)
		);
	});
</script>

<svelte:head>
	<title>{data.locale === 'id' ? 'Verifikasi Transfer' : 'Payment Verifications'} — {t(data.locale, 'app.name')}</title>
</svelte:head>

<StaffShell
	locale={data.locale}
	activePath="/staff/verifications"
	title={data.locale === 'id' ? 'Antrean Verifikasi Transfer Bank (FIFO)' : 'Bank Transfer Verification Queue (FIFO)'}
	subtitle={data.locale === 'id'
		? 'Diproses berdasarkan urutan masuk paling awal agar pelanggan segera mendapatkan e-tiket.'
		: 'Processed in first-in, first-out order so customers receive their e-tickets promptly.'}
	userRole={data.user?.role}
	pendingVerifications={data.queue.length}
>
	{#if data.queue.length > 0}
		<div class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
			<div class="relative flex-1 min-w-[220px]">
				<Search class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" aria-hidden="true" />
				<input
					type="search"
					bind:value={searchQuery}
					placeholder={data.locale === 'id'
						? 'Filter kode booking, nama, atau no. HP...'
						: 'Filter by booking code, name, or phone...'}
					aria-label={data.locale === 'id' ? 'Filter antrean verifikasi' : 'Filter verification queue'}
					class="min-h-[42px] w-full rounded-xl border border-slate-300 pl-9 pr-3 text-sm text-slate-900 focus:border-[#0066CC] focus:outline-none"
				/>
			</div>
			<span class="tabular-nums rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-800">
				{filteredQueue.length} / {data.queue.length} {data.locale === 'id' ? 'menunggu' : 'pending'}
			</span>
		</div>
	{/if}

	{#if filteredQueue.length === 0}
		<EmptyState
			message={data.queue.length === 0
				? data.locale === 'id'
					? 'Antrean verifikasi kosong. Semua transfer telah diproses.'
					: 'Verification queue is empty. All transfers have been processed.'
				: data.locale === 'id'
					? 'Tidak ada antrean yang cocok dengan pencarian Anda.'
					: 'No queued transfers match your search.'}
		/>
	{:else}
		<div class="space-y-3">
			{#each filteredQueue as item, idx (item.payment.id)}
				<div
					class="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs transition-colors hover:border-[#0066CC]/40"
				>
					<div class="space-y-1.5">
						<div class="flex flex-wrap items-center gap-2">
							<span class="tabular-nums rounded-md bg-slate-100 px-2 py-0.5 text-xs font-bold text-slate-700">
								#{idx + 1}
							</span>
							<CopyCodeButton code={item.booking.bookingCode} locale={data.locale} label="kode booking" size="sm" />
							<TransportModeLabel
								mode={item.trip.vehicle.transportMode}
								locale={data.locale}
								vehicleName={item.trip.vehicle.name}
							/>
						</div>
						<p class="text-sm font-semibold text-slate-800">
							{item.booking.contactName} · <span class="font-normal text-slate-600">{item.booking.contactPhone}</span>
						</p>
						<p class="text-xs text-slate-600">
							{item.trip.originStation.code} → {item.trip.destinationStation.code} ·
							{item.payment.createdAt
								? formatZonedDateTime(item.payment.createdAt, data.timeZone, data.locale)
								: ''}
						</p>
					</div>
					<div class="flex items-center gap-3">
						<span class="tabular-nums text-base font-bold text-[#0066CC]">
							{formatIdr(item.payment.amountIdr, data.locale)}
						</span>
						<a
							href={`/staff/verifications/${item.payment.id}`}
							class="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#0066CC] px-3.5 text-xs font-semibold text-white no-underline transition-colors hover:bg-[#0052A3]"
						>
							<span>{data.locale === 'id' ? 'Periksa' : 'Review'}</span>
							<ArrowRight class="h-3.5 w-3.5" aria-hidden="true" />
						</a>
					</div>
				</div>
			{/each}
		</div>
	{/if}
</StaffShell>

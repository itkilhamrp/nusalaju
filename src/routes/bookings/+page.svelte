<!-- Copyright (C) 2026 Transport Reservation Contributors -->
<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->

<script lang="ts">
	import { Block } from 'konsta/svelte';
	import { Ticket, ArrowRight, Search } from '@lucide/svelte';
	import { t } from '#lib/i18n/index.ts';
	import { formatIdr } from '#lib/domain/pricing.ts';
	import { formatZonedDateTime } from '#lib/domain/time.ts';
	import CopyCodeButton from '#lib/components/ui/CopyCodeButton.svelte';
	import StatusBadge from '#lib/components/ui/StatusBadge.svelte';
	import EmptyState from '#lib/components/ui/EmptyState.svelte';
	import Pagination from '#lib/components/ui/Pagination.svelte';
	import TransportModeLabel from '#lib/components/ui/TransportModeLabel.svelte';

	let { data } = $props();

	const statusTabs = [
		{ value: '', labelId: 'Semua', labelEn: 'All' },
		{ value: 'pending_payment', labelId: 'Menunggu Bayar', labelEn: 'Awaiting Payment' },
		{ value: 'awaiting_verification', labelId: 'Verifikasi', labelEn: 'Verifying' },
		{ value: 'confirmed', labelId: 'Terkonfirmasi', labelEn: 'Confirmed' },
		{ value: 'cancelled', labelId: 'Dibatalkan', labelEn: 'Cancelled' },
		{ value: 'expired', labelId: 'Kedaluwarsa', labelEn: 'Expired' }
	];
</script>

<svelte:head>
	<title>{t(data.locale, 'nav.bookings')} — {t(data.locale, 'app.name')}</title>
</svelte:head>

<div class="mx-auto max-w-4xl py-6">
	<Block class="!my-0 space-y-5">
		<div class="flex flex-wrap items-center justify-between gap-3">
			<h1 class="text-2xl font-bold tracking-tight text-slate-900">
				{t(data.locale, 'nav.bookings')}
			</h1>
			<a
				href="/search"
				class="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-brand-primary px-4 text-sm font-semibold text-white hover:bg-brand-primary/90"
			>
				{t(data.locale, 'nav.search')}
				<ArrowRight class="h-4 w-4" />
			</a>
		</div>

		<form method="GET" class="flex flex-col gap-2 sm:flex-row">
			{#if data.selectedStatus}<input type="hidden" name="status" value={data.selectedStatus} />{/if}
			<div class="relative flex-1">
				<Search class="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#52525B]" aria-hidden="true" />
				<input
					type="search"
					name="q"
					value={data.query}
					aria-label={t(data.locale, 'bookings.searchPlaceholder')}
					placeholder={t(data.locale, 'bookings.searchPlaceholder')}
					class="min-h-[44px] w-full rounded-xl border border-black/15 bg-white pr-3 pl-10 text-[0.9375rem] text-[#111827]"
				/>
			</div>
			<button
				type="submit"
				class="interactive-transition min-h-[44px] rounded-xl bg-brand-primary px-5 text-[0.875rem] font-semibold text-white hover:opacity-95"
			>
				{t(data.locale, 'common.search')}
			</button>
		</form>

		<div class="flex flex-wrap gap-2">
			{#each statusTabs as tab (tab.value)}
				<a
					href={tab.value ? `/bookings?status=${tab.value}` : '/bookings'}
					class="min-h-[38px] inline-flex items-center rounded-full px-3.5 text-xs font-semibold transition-colors {data.selectedStatus === tab.value
						? 'bg-brand-primary text-white'
						: 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'}"
				>
					{data.locale === 'id' ? tab.labelId : tab.labelEn}
				</a>
			{/each}
		</div>

		{#if data.result.items.length === 0}
			<EmptyState message={data.locale === 'id' ? 'Belum ada pesanan tiket.' : 'No ticket bookings yet.'} />
		{:else}
			<div class="space-y-3">
				{#each data.result.items as b (b.id)}
					<a
						href={`/bookings/${b.bookingCode}`}
						class="block rounded-2xl border border-slate-200 bg-white p-4 shadow-xs transition hover:border-brand-primary/40"
					>
						<div class="flex flex-wrap items-start justify-between gap-3">
							<div class="space-y-1">
								<div class="flex flex-wrap items-center gap-2">
									<CopyCodeButton code={b.bookingCode} locale={data.locale} label="kode booking" size="sm" stopPropagation={true} />
									<StatusBadge status={b.status} locale={data.locale} />
								</div>
								<p class="text-sm font-semibold text-slate-800">
									{b.trip.originStation.name} ({b.trip.originStation.code}) → {b.trip.destinationStation.name} ({b.trip.destinationStation.code})
								</p>
								<TransportModeLabel mode={b.trip.vehicle.transportMode} locale={data.locale} vehicleName={b.trip.vehicle.name} />
								<p class="text-xs text-slate-500">
									{formatZonedDateTime(b.trip.departureAt, data.timeZone, data.locale)} · {b.seats.length}
									{data.locale === 'id' ? 'kursi' : 'seat(s)'} ({b.seats.map((s) => s.seatLabel).join(', ')})
								</p>
							</div>
							<div class="text-right">
								<p class="tabular-nums text-base font-bold text-slate-900">
									{formatIdr(b.totalAmountIdr, data.locale)}
								</p>
								<span class="mt-1 inline-flex items-center gap-1 text-xs font-medium text-brand-primary">
									<Ticket class="h-3.5 w-3.5" />
									{data.locale === 'id' ? 'Lihat Detail' : 'View Detail'}
								</span>
							</div>
						</div>
					</a>
				{/each}
			</div>

			<Pagination
				page={data.result.page}
				totalPages={data.result.totalPages}
				basePath="/bookings" query={{ status: data.selectedStatus || undefined }}
				locale={data.locale}
			/>
		{/if}
	</Block>
</div>

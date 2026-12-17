<!-- Copyright (C) 2026 Transport Reservation Contributors -->
<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->

<script lang="ts">
	import { Button } from 'konsta/svelte';
	import { ArrowRight, QrCode, RotateCcw, Search } from '@lucide/svelte';
	import { t } from '#lib/i18n/index.ts';
	import { formatIdr } from '#lib/domain/pricing.ts';
	import { formatZonedDateTime } from '#lib/domain/time.ts';
	import StaffShell from '#lib/components/staff/StaffShell.svelte';
	import CopyCodeButton from '#lib/components/ui/CopyCodeButton.svelte';
	import StatusBadge from '#lib/components/ui/StatusBadge.svelte';
	import Pagination from '#lib/components/ui/Pagination.svelte';
	import EmptyState from '#lib/components/ui/EmptyState.svelte';
	import TransportModeLabel from '#lib/components/ui/TransportModeLabel.svelte';

	let { data } = $props();
	const hasFilter = $derived(Boolean(data.query || data.status));
</script>

<svelte:head>
	<title>{data.locale === 'id' ? 'Cari Pesanan' : 'Search Bookings'} — {t(data.locale, 'app.name')}</title>
</svelte:head>

<StaffShell
	locale={data.locale}
	activePath="/staff/bookings"
	title={data.locale === 'id' ? 'Cari Pesanan & Kelola Refund' : 'Search Bookings & Refunds'}
	subtitle={data.locale === 'id'
		? 'Klik kode booking untuk salin otomatis, atau buka Check-In langsung bagi pesanan terkonfirmasi.'
		: 'Click any booking code to copy instantly, or jump straight to Check-In for confirmed orders.'}
	userRole={data.user?.role}
>
	<form method="GET" class="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
		<div class="flex flex-wrap items-center gap-2">
			<div class="relative flex-1 min-w-[200px]">
				<Search class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" aria-hidden="true" />
				<label for="staff-q" class="sr-only">{data.locale === 'id' ? 'Cari pesanan' : 'Search bookings'}</label>
				<input
					id="staff-q"
					name="q"
					type="search"
					value={data.query}
					placeholder={data.locale === 'id' ? 'Kode booking, nama, atau HP...' : 'Booking code, name, or phone...'}
					class="min-h-[44px] w-full rounded-xl border border-slate-300 pl-9 pr-3 text-sm focus:border-[#0066CC] focus:outline-none"
				/>
			</div>

			<label for="staff-status" class="sr-only">Status</label>
			<select
				id="staff-status"
				name="status"
				class="min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm"
			>
				<option value="">{data.locale === 'id' ? 'Semua Status' : 'All Statuses'}</option>
				<option value="pending_payment" selected={data.status === 'pending_payment'}>
					{t(data.locale, 'status.pending_payment')}
				</option>
				<option value="awaiting_verification" selected={data.status === 'awaiting_verification'}>
					{t(data.locale, 'status.awaiting_verification')}
				</option>
				<option value="confirmed" selected={data.status === 'confirmed'}>
					{t(data.locale, 'status.confirmed')}
				</option>
				<option value="cancelled" selected={data.status === 'cancelled'}>
					{t(data.locale, 'status.cancelled')}
				</option>
				<option value="expired" selected={data.status === 'expired'}>
					{t(data.locale, 'status.expired')}
				</option>
			</select>

			<Button type="submit" class="!h-auto min-h-[44px] py-2.5 sm:w-auto">
				{data.locale === 'id' ? 'Cari' : 'Search'}
			</Button>

			{#if hasFilter}
				<a
					href="/staff/bookings"
					title={data.locale === 'id' ? 'Reset filter' : 'Reset filters'}
					aria-label={data.locale === 'id' ? 'Reset filter' : 'Reset filters'}
					class="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-slate-300 bg-white px-3 text-slate-700 no-underline transition-colors hover:bg-slate-50"
				>
					<RotateCcw class="h-4 w-4" aria-hidden="true" />
				</a>
			{/if}
		</div>
	</form>

	{#if data.result.items.length === 0}
		<EmptyState
			message={data.locale === 'id'
				? 'Tidak ditemukan pesanan yang sesuai.'
				: 'No matching bookings found.'}
		/>
	{:else}
		<div class="space-y-3">
			{#each data.result.items as b (b.id)}
				<div
					class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs transition-colors hover:border-[#0066CC]/40"
				>
					<div class="space-y-1.5">
						<div class="flex flex-wrap items-center gap-2">
							<CopyCodeButton code={b.bookingCode} locale={data.locale} label="kode booking" size="sm" />
							<StatusBadge status={b.status} locale={data.locale} />
							{#if b.refundStatus !== 'none'}
								<span class="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold uppercase text-amber-800">
									Refund: {b.refundStatus}
								</span>
							{/if}
						</div>
						<p class="text-sm font-semibold text-slate-800">
							{b.contactName} · <span class="font-normal text-slate-600">{b.contactPhone}</span>
						</p>
						<div class="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-600">
							<TransportModeLabel
								mode={b.trip.vehicle.transportMode}
								locale={data.locale}
								vehicleName={b.trip.vehicle.name}
							/>
							<span>
								· {b.trip.originStation.code} → {b.trip.destinationStation.code} ·
								{formatZonedDateTime(b.trip.departureAt, data.timeZone, data.locale)}
							</span>
						</div>
					</div>
					<div class="flex flex-col items-end gap-2">
						<div class="text-right">
							<p class="tabular-nums text-base font-bold text-[#0066CC]">
								{formatIdr(b.totalAmountIdr, data.locale)}
							</p>
							<p class="text-xs text-slate-600">
								{b.seats.length} {data.locale === 'id' ? 'kursi' : 'seat(s)'}
							</p>
						</div>
						<div class="flex flex-wrap items-center gap-2">
							{#if b.status === 'confirmed'}
								<a
									href={`/staff/check-in?code=${encodeURIComponent(b.bookingCode)}`}
									class="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-3 text-xs font-semibold text-emerald-800 no-underline transition-colors hover:bg-emerald-100"
								>
									<QrCode class="h-3.5 w-3.5" aria-hidden="true" />
									<span>Check-In</span>
								</a>
							{/if}
							<a
								href={`/staff/bookings/${b.bookingCode}`}
								class="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-800 no-underline transition-colors hover:border-[#0066CC]/40 hover:text-[#0066CC]"
							>
								<span>{data.locale === 'id' ? 'Detail' : 'Details'}</span>
								<ArrowRight class="h-3.5 w-3.5" aria-hidden="true" />
							</a>
						</div>
					</div>
				</div>
			{/each}
		</div>

		<Pagination
			page={data.result.page}
			totalPages={data.result.totalPages}
			basePath="/staff/bookings"
			query={{ q: data.query || undefined, status: data.status || undefined }}
			locale={data.locale}
		/>
	{/if}
</StaffShell>

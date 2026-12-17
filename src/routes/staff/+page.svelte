<!-- Copyright (C) 2026 Transport Reservation Contributors -->
<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->

<script lang="ts">
	import {
		Armchair,
		CalendarClock,
		ClipboardCheck,
		Users
	} from '@lucide/svelte';
	import { t } from '#lib/i18n/index.ts';
	import { formatZonedTime } from '#lib/domain/time.ts';
	import { getAvailableSeatCount } from '#lib/domain/seat-availability.ts';
	import StaffShell from '#lib/components/staff/StaffShell.svelte';
	import EmptyState from '#lib/components/ui/EmptyState.svelte';
	import TransportModeLabel from '#lib/components/ui/TransportModeLabel.svelte';

	let { data } = $props();

	const totalSeatsToday = $derived(
		data.todayTrips.reduce((sum, trip) => sum + trip.totalActiveSeats, 0)
	);
	const totalAvailableToday = $derived(
		data.todayTrips.reduce((sum, trip) => sum + getAvailableSeatCount(trip), 0)
	);
	const totalOccupiedToday = $derived(Math.max(0, totalSeatsToday - totalAvailableToday));
</script>

<svelte:head>
	<title>{t(data.locale, 'nav.staff')} — {t(data.locale, 'app.name')}</title>
</svelte:head>

<StaffShell
	locale={data.locale}
	activePath="/staff"
	title={data.locale === 'id' ? 'Operasional Loket & Petugas' : 'Staff Operations'}
	subtitle={`${data.todayStr} · ${data.timeZone}`}
	userRole={data.user?.role}
	pendingVerifications={data.pendingCount}
>
	{#if data.pendingCount > 0}
		<div class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-5 py-3.5">
			<div class="flex items-center gap-2.5 text-sm text-amber-900">
				<ClipboardCheck class="h-5 w-5 shrink-0 text-amber-700" aria-hidden="true" />
				<p>
					<strong class="tabular-nums">{data.pendingCount}</strong>
					{data.locale === 'id'
						? 'bukti transfer bank menunggu verifikasi petugas.'
						: 'bank transfer proofs are awaiting staff verification.'}
				</p>
			</div>
			<a
				href="/staff/verifications"
				class="inline-flex min-h-[38px] items-center rounded-xl bg-amber-700 px-3.5 text-xs font-semibold text-white no-underline transition-colors hover:bg-amber-800"
			>
				{data.locale === 'id' ? 'Periksa Antrean' : 'Review Queue'}
			</a>
		</div>
	{/if}

	<!-- 4 Live Operational KPI Cards (Zero duplicate sidebar menu cards) -->
	<div class="grid grid-cols-2 gap-3 lg:grid-cols-4">
		<div class="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
			<div class="flex items-center justify-between text-slate-600">
				<span class="text-xs font-medium">{data.locale === 'id' ? 'Keberangkatan Hari Ini' : "Today's Trips"}</span>
				<CalendarClock class="h-4 w-4 text-[#0066CC]" aria-hidden="true" />
			</div>
			<p class="tabular-nums mt-2 text-2xl font-bold text-slate-900">{data.todayTrips.length}</p>
		</div>

		<div class="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
			<div class="flex items-center justify-between text-slate-600">
				<span class="text-xs font-medium">{data.locale === 'id' ? 'Antrean Verifikasi' : 'Pending Verify'}</span>
				<ClipboardCheck class="h-4 w-4 text-amber-700" aria-hidden="true" />
			</div>
			<p class="tabular-nums mt-2 text-2xl font-bold {data.pendingCount > 0 ? 'text-amber-700' : 'text-emerald-700'}">
				{data.pendingCount}
			</p>
		</div>

		<div class="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
			<div class="flex items-center justify-between text-slate-600">
				<span class="text-xs font-medium">{data.locale === 'id' ? 'Kursi Terisi Hari Ini' : 'Seats Occupied'}</span>
				<Users class="h-4 w-4 text-[#0066CC]" aria-hidden="true" />
			</div>
			<p class="tabular-nums mt-2 text-2xl font-bold text-[#0066CC]">{totalOccupiedToday}</p>
		</div>

		<div class="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
			<div class="flex items-center justify-between text-slate-600">
				<span class="text-xs font-medium">{data.locale === 'id' ? 'Sisa Kursi Tersedia' : 'Seats Available'}</span>
				<Armchair class="h-4 w-4 text-emerald-700" aria-hidden="true" />
			</div>
			<p class="tabular-nums mt-2 text-2xl font-bold text-emerald-700">{totalAvailableToday}</p>
		</div>
	</div>

	<!-- Today's Departures -->
	<section class="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
		<div class="mb-4 flex flex-wrap items-center justify-between gap-2">
			<h2 class="text-base font-bold text-slate-900">
				{data.locale === 'id' ? 'Keberangkatan Hari Ini' : "Today's Departures"}
			</h2>
			<span class="tabular-nums rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
				{data.todayTrips.length} {data.locale === 'id' ? 'jadwal' : 'trips'}
			</span>
		</div>

		{#if data.todayTrips.length === 0}
			<EmptyState
				message={data.locale === 'id'
					? 'Tidak ada jadwal keberangkatan hari ini.'
					: 'No departures scheduled for today.'}
			/>
		{:else}
			<div class="divide-y divide-slate-100">
				{#each data.todayTrips as trip (trip.id)}
					{@const available = getAvailableSeatCount(trip)}
					{@const occupied = Math.max(0, trip.totalActiveSeats - available)}
					{@const pct = trip.totalActiveSeats > 0 ? Math.round((occupied / trip.totalActiveSeats) * 100) : 0}
					<div class="flex flex-wrap items-center justify-between gap-4 py-3.5">
						<div class="min-w-0 flex-1 space-y-1.5">
							<div class="flex flex-wrap items-center gap-2">
								<span class="tabular-nums text-base font-bold text-[#0066CC]">
									{formatZonedTime(trip.departureAt, data.timeZone, data.locale)}
								</span>
								<span class="text-sm font-bold text-slate-900">
									{trip.originStation.city} ({trip.originStation.code}) → {trip.destinationStation.city} ({trip.destinationStation.code})
								</span>
							</div>
							<div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
								<TransportModeLabel
									mode={trip.vehicle.transportMode}
									locale={data.locale}
									vehicleName={trip.vehicle.name}
								/>
								<span class="tabular-nums font-semibold {available === 0 ? 'text-red-700' : 'text-emerald-700'}">
									{available} / {trip.totalActiveSeats}
									{data.locale === 'id' ? 'kursi tersisa' : 'seats left'}
								</span>
							</div>
							<div class="flex max-w-xs items-center gap-2">
								<div class="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100">
									<div
										class="h-full rounded-full {pct >= 90 ? 'bg-red-600' : pct >= 60 ? 'bg-amber-500' : 'bg-[#0066CC]'}"
										style={`width: ${pct}%`}
									></div>
								</div>
								<span class="tabular-nums text-[11px] font-medium text-slate-600">
									{pct}% {data.locale === 'id' ? 'terisi' : 'full'}
								</span>
							</div>
						</div>

						<div class="flex flex-wrap items-center gap-2">
							<a
								href={`/staff/counter?tripId=${trip.id}`}
								class="inline-flex min-h-[40px] items-center rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 no-underline transition-colors hover:bg-slate-50"
							>
								{data.locale === 'id' ? 'Jual Loket' : 'Sell Counter'}
							</a>
							<a
								href={`/staff/trips/${trip.id}/manifest`}
								class="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#0066CC]/10 px-3.5 text-xs font-semibold text-[#0066CC] no-underline transition-colors hover:bg-[#0066CC]/20"
							>
								<Users class="h-3.5 w-3.5" aria-hidden="true" />
								Manifest
							</a>
						</div>
					</div>
				{/each}
			</div>
		{/if}
	</section>
</StaffShell>

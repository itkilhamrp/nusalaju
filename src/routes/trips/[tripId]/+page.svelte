<!-- Copyright (C) 2026 Transport Reservation Contributors -->
<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->

<script lang="ts">
	import { ArrowLeft, Clock, Info, MapPin } from '@lucide/svelte';
	import type { PageData } from './$types';
	import { formatIdr } from '#lib/domain/pricing.ts';
	import { formatDuration, formatZonedDateTime, formatZonedTime } from '#lib/domain/time.ts';
	import { t } from '#lib/i18n/index.ts';
	import BookingStepper from '#lib/components/booking/BookingStepper.svelte';
	import DataCard from '#lib/components/ui/DataCard.svelte';
	import JourneyTimeline from '#lib/components/ui/JourneyTimeline.svelte';
	import SeatMap, { type SeatCell } from '#lib/components/ui/SeatMap.svelte';
	import TransportModeLabel from '#lib/components/ui/TransportModeLabel.svelte';

	interface Props {
		data: PageData;
	}

	let { data }: Props = $props();

	let liveSeats = $state<SeatCell[]>([]);
	$effect(() => {
		liveSeats = data.seats;
	});
	let selectedIds = $state<string[]>([]);

	const isStaffOrAdmin = $derived(data.user?.role === 'staff' || data.user?.role === 'admin');
	const canSelectSeats = $derived(
		data.trip.status === 'scheduled' && (!data.user || data.user.role === 'customer')
	);
	const selectedSeatObjects = $derived(
		liveSeats.filter((s) => selectedIds.includes(s.id) && s.displayState === 'available')
	);
	const selectedTotal = $derived(selectedSeatObjects.reduce((sum, s) => sum + s.priceIdr, 0));

	function toggleSeat(seatId: string) {
		if (!canSelectSeats) return;
		if (selectedIds.includes(seatId)) {
			selectedIds = selectedIds.filter((id) => id !== seatId);
		} else if (selectedIds.length < data.maxSeatsPerBooking) {
			selectedIds = [...selectedIds, seatId];
		}
	}

	$effect(() => {
		const refresh = async () => {
			if (document.visibilityState !== 'visible') return;
			try {
				const res = await fetch(`/api/trips/${data.trip.id}/seats`, { cache: 'no-store' });
				if (!res.ok) return;
				const payload = (await res.json()) as { seats: SeatCell[] };
				liveSeats = payload.seats;
				const avail = new Set(
					payload.seats.filter((s) => s.displayState === 'available').map((s) => s.id)
				);
				selectedIds = selectedIds.filter((id) => avail.has(id));
			} catch {
				// Ignore transient polling error
			}
		};

		const timer = setInterval(() => {
			void refresh();
		}, 15_000);
		return () => clearInterval(timer);
	});

	const bookUrl = $derived(
		`/trips/${data.trip.id}/book?seats=${encodeURIComponent(selectedIds.join(','))}`
	);
</script>

<svelte:head>
	<title>
		{data.trip.originStation.code} → {data.trip.destinationStation.code} — {t(data.locale, 'app.name')}
	</title>
</svelte:head>

<div class="space-y-5 pb-32 md:pb-0">
	<div class="flex items-center justify-between gap-3">
		<a
			href="/"
			class="inline-flex min-h-[40px] items-center gap-1.5 text-sm font-medium text-[#0066CC] no-underline hover:underline"
		>
			<ArrowLeft class="h-4 w-4" aria-hidden="true" />
			{t(data.locale, 'trip.backToSearch')}
		</a>
	</div>

	<BookingStepper currentStep={2} locale={data.locale} />

	<DataCard>
		<h1 class="sr-only">
			{data.trip.originStation.city} ({data.trip.originStation.code}) — {data.trip.destinationStation.city} ({data.trip.destinationStation.code})
		</h1>
		<div class="mb-4">
			<JourneyTimeline
				departureAt={data.trip.departureAt}
				arrivalAt={data.trip.arrivalAt}
				originStation={data.trip.originStation}
				destinationStation={data.trip.destinationStation}
				timeZone={data.timeZone}
				locale={data.locale}
			/>
		</div>
		{#if data.trip.originStation.address || data.trip.destinationStation.address}
			<p class="mb-2 flex items-start gap-1.5 text-[0.8125rem] text-[#52525B]">
				<MapPin class="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand-primary" aria-hidden="true" />
				<span>
					{data.trip.originStation.address ?? data.trip.originStation.name}
					{#if data.trip.destinationStation.address}
						→ {data.trip.destinationStation.address}
					{/if}
				</span>
			</p>
		{/if}
		<div class="tabular-nums flex flex-wrap gap-x-5 gap-y-1 text-[0.9375rem] text-[#4B5563]">
			<span>
				{t(data.locale, 'trip.departure')}:
				{formatZonedDateTime(data.trip.departureAt, data.timeZone, data.locale)}
			</span>
			<span>
				{t(data.locale, 'trip.arrival')}:
				{formatZonedTime(data.trip.arrivalAt, data.timeZone, data.locale)}
			</span>
			<span class="inline-flex items-center gap-1">
				<Clock class="h-4 w-4 text-[#6B7280]" aria-hidden="true" />
				{formatDuration(data.trip.departureAt, data.trip.arrivalAt, data.locale)}
			</span>
			<TransportModeLabel mode={data.trip.vehicle.transportMode} locale={data.locale} vehicleName={data.trip.vehicle.name} />
		</div>

		<div class="mt-4 flex flex-wrap gap-3 border-t border-black/10 pt-3 text-[0.875rem]">
			{#each data.trip.fares as fare (fare.seatClass)}
				<div class="tabular-nums rounded-lg bg-[#F2F2F7] px-3 py-1.5">
					<span class="font-medium text-[#374151]">{t(data.locale, `seatClass.${fare.seatClass}`)}:</span>
					<span class="ml-1 font-bold text-[#C2410C]">{formatIdr(fare.priceIdr, data.locale)}</span>
				</div>
			{/each}
		</div>
	</DataCard>

	<DataCard title={t(data.locale, 'trip.detailTitle')}>
		<p class="mb-3 text-[0.875rem] text-[#4B5563]">
			{t(data.locale, 'seat.selectPrompt', { max: data.maxSeatsPerBooking })}
			{t(data.locale, 'seat.liveRefresh')}
		</p>
		{#if data.requestedPassengers > 1 && canSelectSeats}
			<div
				aria-live="polite"
				class="mb-4 flex items-center justify-between gap-2 rounded-xl border border-brand-primary/20 bg-brand-primary/5 px-3.5 py-2.5 text-[0.8125rem] font-medium text-[#111827]"
			>
				<span>{t(data.locale, 'seat.passengerTarget', { target: data.requestedPassengers })}</span>
				<span class="tabular-nums font-bold text-brand-primary">
					{selectedSeatObjects.length} / {data.requestedPassengers}
				</span>
			</div>
		{/if}

		{#if !data.user}
			<div class="mb-4 flex items-start gap-2 rounded-xl border border-sky-200 bg-sky-50 p-3 text-[0.875rem] text-sky-900">
				<Info class="mt-0.5 h-4 w-4 shrink-0 text-[#0066CC]" aria-hidden="true" />
				<span>{t(data.locale, 'trip.guestSeatNotice')}</span>
			</div>
		{:else if isStaffOrAdmin}
			<div class="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-[0.875rem] text-amber-900">
				<span>{t(data.locale, 'trip.staffCounterNotice')}</span>
				<a
					href="/staff/counter"
					class="font-semibold text-[#0066CC] no-underline hover:underline"
				>
					{t(data.locale, 'nav.counter')} →
				</a>
			</div>
		{/if}

		<SeatMap
			rows={data.trip.vehicle.layoutRows}
			columns={data.trip.vehicle.layoutColumns}
			aisleAfter={data.trip.vehicle.layoutAisleAfter}
			seats={liveSeats}
			{selectedIds}
			maxSelectable={data.maxSeatsPerBooking}
			readonly={!canSelectSeats}
			locale={data.locale}
			onToggle={toggleSeat}
		/>

		<div
			class="fixed inset-x-0 bottom-[calc(56px+env(safe-area-inset-bottom))] z-20 flex flex-row items-center justify-between gap-3 border-t border-black/12 bg-white/95 px-4 py-3 shadow-[0_-4px_16px_rgba(0,0,0,0.08)] backdrop-blur-xl md:static md:mt-5 md:border-t md:bg-transparent md:px-0 md:pt-4 md:pb-0 md:shadow-none md:backdrop-blur-none"
		>
			<div>
				<div class="text-[0.875rem] text-[#4B5563]">
					{t(data.locale, 'seat.selectedCount', { count: selectedSeatObjects.length })}
					{#if selectedSeatObjects.length > 0}
						<span class="ml-1 font-mono font-semibold text-[#111827]">
							({selectedSeatObjects.map((s) => s.seatLabel).join(', ')})
						</span>
					{/if}
				</div>
				<div class="tabular-nums text-[1.125rem] font-bold text-[#C2410C]">
					{formatIdr(selectedTotal, data.locale)}
				</div>
			</div>

			{#if !data.user}
				{#if selectedSeatObjects.length > 0}
					<a
						href={`/login?redirectTo=${encodeURIComponent(bookUrl)}`}
						class="interactive-transition inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[#0066CC] px-5 text-[0.9375rem] font-semibold text-white no-underline hover:opacity-95"
					>
						{t(data.locale, 'trip.loginToContinue')}
					</a>
				{:else}
					<a
						href={`/login?redirectTo=${encodeURIComponent(`/trips/${data.trip.id}`)}`}
						class="interactive-transition inline-flex min-h-[44px] items-center justify-center rounded-xl border border-black/15 bg-white px-5 text-[0.9375rem] font-semibold text-[#111827] no-underline hover:bg-black/5"
					>
						{t(data.locale, 'trip.loginToBook')}
					</a>
				{/if}
			{:else if canSelectSeats}
				{#if selectedSeatObjects.length > 0}
					<a
						href={bookUrl}
						class="interactive-transition inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[#0066CC] px-5 text-[0.9375rem] font-semibold text-white no-underline hover:opacity-95"
					>
						{t(data.locale, 'trip.proceedBooking')}
					</a>
				{:else}
					<button
						type="button"
						disabled
						class="min-h-[44px] cursor-not-allowed rounded-xl bg-slate-300 px-5 text-[0.9375rem] font-semibold text-slate-600"
					>
						{t(data.locale, 'trip.selectSeatFirst')}
					</button>
				{/if}
			{:else if data.user.role === 'staff' || data.user.role === 'admin'}
				<a
					href={`/staff/counter?tripId=${data.trip.id}`}
					class="interactive-transition inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[#0066CC] px-5 text-[0.9375rem] font-semibold text-white no-underline hover:bg-[#0052A3]"
				>
					{data.locale === 'id' ? 'Jual via Loket Tunai' : 'Sell at Cash Counter'}
				</a>
			{/if}
		</div>
	</DataCard>
</div>

<!-- Copyright (C) 2026 Transport Reservation Contributors -->
<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->

<script lang="ts">
	import {
		CalendarDays,
		ChevronDown,
		MapPin,
		RotateCcw,
		SlidersHorizontal,
		X
	} from '@lucide/svelte';
	import type { Locale, PaginatedResult, TripSummary } from '#lib/domain/types.ts';
	import { formatIdr } from '#lib/domain/pricing.ts';
	import { formatZonedDateTime } from '#lib/domain/time.ts';
	import { getAvailableSeatCount } from '#lib/domain/seat-availability.ts';
	import { t } from '#lib/i18n/index.ts';
	import EmptyState from '#lib/components/ui/EmptyState.svelte';
	import JourneyTimeline from '#lib/components/ui/JourneyTimeline.svelte';
	import Pagination from '#lib/components/ui/Pagination.svelte';
	import TransportModeLabel from '#lib/components/ui/TransportModeLabel.svelte';

	interface FilterChip {
		key: string;
		label: string;
		removeHref: string;
	}

	interface Props {
		locale: Locale;
		timeZone: string;
		results: PaginatedResult<TripSummary>;
		filters: Record<string, string>;
		origin: string;
		destination: string;
		date: string;
		mode: string;
		passengers: number;
		sort: string;
		timeWindow: string;
		seatClass: string;
		activeFilterChips: FilterChip[];
	}

	let {
		locale,
		timeZone,
		results,
		filters,
		origin,
		destination,
		date,
		mode,
		passengers,
		sort = $bindable(),
		timeWindow = $bindable(),
		seatClass = $bindable(),
		activeFilterChips
	}: Props = $props();

	let desktopFilterFormEl: HTMLFormElement | undefined = $state();
	let mobileFilterFormEl: HTMLFormElement | undefined = $state();
	const hasAnyActiveFilter = $derived(activeFilterChips.length > 0);
</script>

<div class="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start">
	<!-- Desktop Sticky Left Filter Sidebar -->
	<aside class="hidden lg:col-span-3 lg:block">
		<form
			bind:this={desktopFilterFormEl}
			method="GET"
			action="/search"
			class="sticky top-20 space-y-4 rounded-2xl border border-black/10 bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)]"
		>
			{#if origin}<input type="hidden" name="origin" value={origin} />{/if}
			{#if destination}<input type="hidden" name="destination" value={destination} />{/if}
			{#if date}<input type="hidden" name="date" value={date} />{/if}
			{#if mode}<input type="hidden" name="mode" value={mode} />{/if}
			{#if passengers > 1}<input type="hidden" name="passengers" value={passengers} />{/if}

			<div class="flex items-center justify-between gap-2 border-b border-black/8 pb-3">
				<div class="inline-flex items-center gap-1.5 text-[0.875rem] font-bold text-[#111827]">
					<SlidersHorizontal class="h-4 w-4 text-brand-primary" aria-hidden="true" />
					<span>{t(locale, 'search.filterSortTitle')}</span>
				</div>
				{#if hasAnyActiveFilter}
					<a
						href="/"
						class="inline-flex items-center gap-1 text-[0.75rem] font-semibold text-brand-primary no-underline hover:underline"
					>
						<RotateCcw class="h-3.5 w-3.5" aria-hidden="true" />
						<span>{t(locale, 'search.resetFilters')}</span>
					</a>
				{/if}
			</div>

			<label class="block">
				<span class="mb-1.5 block text-[0.8125rem] font-semibold text-[#374151]">
					{t(locale, 'search.sortLabel')}
				</span>
				<select
					name="sort"
					bind:value={sort}
					onchange={() => desktopFilterFormEl?.requestSubmit()}
					class="min-h-[42px] w-full rounded-xl border border-black/12 bg-[#F8FAFC] px-3 text-[0.875rem] font-medium text-[#111827] focus:border-[#0066CC] focus:bg-white focus:outline-none"
				>
					<option value="departure_asc">{t(locale, 'search.sortDeparture')}</option>
					<option value="price_asc">{t(locale, 'search.sortPrice')}</option>
					<option value="duration_asc">{t(locale, 'search.sortDuration')}</option>
					<option value="seats_desc">{t(locale, 'search.sortSeats')}</option>
				</select>
			</label>

			<label class="block">
				<span class="mb-1.5 block text-[0.8125rem] font-semibold text-[#374151]">
					{t(locale, 'search.timeWindowLabel')}
				</span>
				<select
					name="timeWindow"
					bind:value={timeWindow}
					onchange={() => desktopFilterFormEl?.requestSubmit()}
					class="min-h-[42px] w-full rounded-xl border border-black/12 bg-[#F8FAFC] px-3 text-[0.875rem] font-medium text-[#111827] focus:border-[#0066CC] focus:bg-white focus:outline-none"
				>
					<option value="">{t(locale, 'search.timeAll')}</option>
					<option value="morning">{t(locale, 'search.timeMorning')}</option>
					<option value="afternoon">{t(locale, 'search.timeAfternoon')}</option>
					<option value="evening">{t(locale, 'search.timeEvening')}</option>
					<option value="night">{t(locale, 'search.timeNight')}</option>
				</select>
			</label>

			<label class="block">
				<span class="mb-1.5 block text-[0.8125rem] font-semibold text-[#374151]">
					{t(locale, 'search.seatClassLabel')}
				</span>
				<select
					name="seatClass"
					bind:value={seatClass}
					onchange={() => desktopFilterFormEl?.requestSubmit()}
					class="min-h-[42px] w-full rounded-xl border border-black/12 bg-[#F8FAFC] px-3 text-[0.875rem] font-medium text-[#111827] focus:border-[#0066CC] focus:bg-white focus:outline-none"
				>
					<option value="">{t(locale, 'search.classAll')}</option>
					<option value="executive">{t(locale, 'seatClass.executive')}</option>
					<option value="business">{t(locale, 'seatClass.business')}</option>
					<option value="economy">{t(locale, 'seatClass.economy')}</option>
				</select>
			</label>
		</form>
	</aside>

	<!-- Mobile Collapsible Filter Bar -->
	<details class="rounded-2xl border border-black/10 bg-white p-4 lg:hidden">
		<summary class="flex cursor-pointer list-none items-center justify-between gap-2 text-[0.875rem] font-semibold text-[#111827]">
			<span class="inline-flex items-center gap-1.5">
				<SlidersHorizontal class="h-4 w-4 text-brand-primary" aria-hidden="true" />
				<span>{t(locale, 'search.filterSortTitle')}</span>
			</span>
			<ChevronDown class="h-4 w-4 text-[#52525B]" aria-hidden="true" />
		</summary>

		<form
			bind:this={mobileFilterFormEl}
			method="GET"
			action="/search"
			class="mt-3 grid grid-cols-1 gap-3 border-t border-black/8 pt-3 sm:grid-cols-3"
		>
			{#if origin}<input type="hidden" name="origin" value={origin} />{/if}
			{#if destination}<input type="hidden" name="destination" value={destination} />{/if}
			{#if date}<input type="hidden" name="date" value={date} />{/if}
			{#if mode}<input type="hidden" name="mode" value={mode} />{/if}
			{#if passengers > 1}<input type="hidden" name="passengers" value={passengers} />{/if}

			<label class="block">
				<span class="mb-1 block text-[0.75rem] font-medium text-[#52525B]">
					{t(locale, 'search.sortLabel')}
				</span>
				<select
					name="sort"
					bind:value={sort}
					onchange={() => mobileFilterFormEl?.requestSubmit()}
					class="min-h-[44px] w-full rounded-xl border border-black/12 bg-[#F8FAFC] px-3 text-[0.875rem] font-medium text-[#111827]"
				>
					<option value="departure_asc">{t(locale, 'search.sortDeparture')}</option>
					<option value="price_asc">{t(locale, 'search.sortPrice')}</option>
					<option value="duration_asc">{t(locale, 'search.sortDuration')}</option>
					<option value="seats_desc">{t(locale, 'search.sortSeats')}</option>
				</select>
			</label>

			<label class="block">
				<span class="mb-1 block text-[0.75rem] font-medium text-[#52525B]">
					{t(locale, 'search.timeWindowLabel')}
				</span>
				<select
					name="timeWindow"
					bind:value={timeWindow}
					onchange={() => mobileFilterFormEl?.requestSubmit()}
					class="min-h-[44px] w-full rounded-xl border border-black/12 bg-[#F8FAFC] px-3 text-[0.875rem] font-medium text-[#111827]"
				>
					<option value="">{t(locale, 'search.timeAll')}</option>
					<option value="morning">{t(locale, 'search.timeMorning')}</option>
					<option value="afternoon">{t(locale, 'search.timeAfternoon')}</option>
					<option value="evening">{t(locale, 'search.timeEvening')}</option>
					<option value="night">{t(locale, 'search.timeNight')}</option>
				</select>
			</label>

			<label class="block">
				<span class="mb-1 block text-[0.75rem] font-medium text-[#52525B]">
					{t(locale, 'search.seatClassLabel')}
				</span>
				<select
					name="seatClass"
					bind:value={seatClass}
					onchange={() => mobileFilterFormEl?.requestSubmit()}
					class="min-h-[44px] w-full rounded-xl border border-black/12 bg-[#F8FAFC] px-3 text-[0.875rem] font-medium text-[#111827]"
				>
					<option value="">{t(locale, 'search.classAll')}</option>
					<option value="executive">{t(locale, 'seatClass.executive')}</option>
					<option value="business">{t(locale, 'seatClass.business')}</option>
					<option value="economy">{t(locale, 'seatClass.economy')}</option>
				</select>
			</label>
		</form>
	</details>

	<!-- Search Results Column -->
	<section class="min-w-0 space-y-3.5 lg:col-span-9" aria-label={t(locale, 'search.resultsTitle')}>
		<div class="flex flex-wrap items-baseline justify-between gap-2">
			<h2 class="text-[1.125rem] font-bold tracking-tight text-[#111827]">
				{t(locale, 'search.resultsTitle')}
				<span class="tabular-nums ml-1.5 text-[0.875rem] font-normal text-[#52525B]" aria-live="polite">
					({t(locale, 'search.resultsCount', { count: results.total })})
				</span>
			</h2>
			<p class="text-[0.8125rem] text-[#52525B]">{t(locale, 'search.approxSeats')}</p>
		</div>

		{#if activeFilterChips.length > 0}
			<div class="flex flex-wrap items-center gap-2">
				{#each activeFilterChips as chip (chip.key)}
					<a
						href={chip.removeHref}
						class="interactive-transition inline-flex min-h-[34px] items-center gap-1.5 rounded-full border border-[#0066CC]/30 bg-white px-3 text-[0.75rem] font-semibold text-[#0066CC] no-underline hover:border-[#0066CC] hover:bg-[#EFF6FF] hover:text-[#004C99]"
					>
						<span>{chip.label}</span>
						<X class="h-3.5 w-3.5" aria-hidden="true" />
					</a>
				{/each}
				<a
					href="/"
					class="inline-flex min-h-[34px] items-center gap-1 px-2 text-[0.75rem] font-semibold text-[#52525B] no-underline hover:text-[#0066CC]"
				>
					<RotateCcw class="h-3.5 w-3.5" aria-hidden="true" />
					<span>{t(locale, 'search.resetFilters')}</span>
				</a>
			</div>
		{/if}

		{#if results.items.length === 0}
			<EmptyState message={t(locale, 'search.noResults')} />
		{:else}
			<div class="space-y-3.5">
				{#each results.items as trip (trip.id)}
					{@const activeClass = filters.seatClass}
					{@const totalAvail = getAvailableSeatCount(trip)}
					{@const displayAvail = activeClass
						? (trip.availableByClass[activeClass as keyof typeof trip.availableByClass] ?? 0)
						: totalAvail}
					{@const displayPrice = activeClass
						? (trip.fares.find((f) => f.seatClass === activeClass)?.priceIdr ?? trip.minPriceIdr)
						: trip.minPriceIdr}
					<article
						class="rounded-2xl border border-black/10 bg-white p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition-colors hover:border-[#0066CC]/40"
					>
						<div class="mb-3.5 flex flex-wrap items-center justify-between gap-2 border-b border-black/8 pb-3">
							<TransportModeLabel
								mode={trip.vehicle.transportMode}
								{locale}
								vehicleName={trip.vehicle.name}
							/>
							<span class="tabular-nums inline-flex items-center gap-1.5 text-[0.8125rem] font-medium text-[#52525B]">
								<CalendarDays class="h-3.5 w-3.5 text-brand-primary" aria-hidden="true" />
								{formatZonedDateTime(trip.departureAt, timeZone, locale)}
							</span>
						</div>

						<div class="flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
							<div class="min-w-0 flex-1 space-y-3.5">
								<JourneyTimeline
									departureAt={trip.departureAt}
									arrivalAt={trip.arrivalAt}
									originStation={trip.originStation}
									destinationStation={trip.destinationStation}
									{timeZone}
									{locale}
								/>

								{#if trip.originStation.address || trip.destinationStation.address}
									<div class="flex flex-wrap gap-x-5 gap-y-1 text-[0.8125rem] text-[#52525B]">
										{#if trip.originStation.address}
											<p class="flex items-start gap-1.5">
												<MapPin class="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand-primary" aria-hidden="true" />
												<span>
													<strong class="font-medium text-[#111827]">{t(locale, 'search.boardingPoint')}:</strong>
													{trip.originStation.address}
												</span>
											</p>
										{/if}
										{#if trip.destinationStation.address}
											<p class="flex items-start gap-1.5">
												<MapPin class="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#52525B]" aria-hidden="true" />
												<span>
													<strong class="font-medium text-[#111827]">{t(locale, 'search.dropoffPoint')}:</strong>
													{trip.destinationStation.address}
												</span>
											</p>
										{/if}
									</div>
								{/if}

								<div class="tabular-nums flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-black/8 pt-2.5 text-[0.8125rem]">
									{#each trip.fares as f (f.seatClass)}
										{@const clsLeft = trip.availableByClass[f.seatClass] ?? 0}
										<div class="inline-flex items-baseline gap-1.5">
											<span
												class="font-semibold {activeClass === f.seatClass
													? 'text-brand-primary'
													: 'text-[#111827]'}"
											>
												{t(locale, `seatClass.${f.seatClass}`)}
											</span>
											<span class="text-[#52525B]">
												{formatIdr(f.priceIdr, locale)} ({t(locale, 'search.seatsLeft', { count: clsLeft })})
											</span>
										</div>
									{/each}
								</div>
							</div>

							<div
								class="flex items-center justify-between gap-4 border-t border-black/10 pt-3.5 md:min-w-[195px] md:flex-col md:items-end md:border-t-0 md:border-l md:pt-0 md:pl-5"
							>
								<div class="text-left md:text-right">
									<div class="text-[0.8125rem] text-[#52525B]">
										{activeClass
											? t(locale, `seatClass.${activeClass}`)
											: t(locale, 'search.fromPrice')}
									</div>
									<div class="tabular-nums flex items-baseline gap-1 md:justify-end">
										<span class="text-[1.25rem] font-bold text-[#C2410C]">
											{formatIdr(displayPrice, locale)}
										</span>
										<span class="text-[0.8125rem] text-[#52525B]">
											{t(locale, 'search.perSeat')}
										</span>
									</div>
									{#if passengers > 1}
										<div class="tabular-nums text-[0.75rem] font-medium text-[#52525B]">
											{t(locale, 'search.estTotalForPassengers', {
												total: formatIdr(displayPrice * passengers, locale),
												count: passengers
											})}
										</div>
									{/if}
									<div
										class="tabular-nums mt-0.5 text-[0.8125rem] font-semibold {displayAvail <= 4
											? 'text-amber-800'
											: 'text-emerald-800'}"
									>
										{displayAvail <= 4
											? t(locale, 'search.seatsFewLeft', { count: displayAvail })
											: t(locale, 'search.seatsAvailable', { count: displayAvail })}
									</div>
								</div>

								<a
									href={`/trips/${trip.id}${passengers > 1 ? `?passengers=${passengers}` : ''}`}
									class="interactive-transition inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[#0066CC] px-5 text-[0.9375rem] font-semibold text-white no-underline hover:bg-[#0052A3] md:w-full"
								>
									{t(locale, 'search.selectSeats')}
								</a>
							</div>
						</div>
					</article>
				{/each}
			</div>

			<Pagination
				page={results.page}
				totalPages={results.totalPages}
				basePath="/search"
				query={filters}
				{locale}
			/>
		{/if}
	</section>
</div>

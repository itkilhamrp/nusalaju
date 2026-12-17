<!-- Copyright (C) 2026 Transport Reservation Contributors -->
<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->

<script lang="ts">
	import type { PageData } from './$types';
	import { t } from '#lib/i18n/index.ts';
	import LandingHeroSearch from '#lib/components/landing/LandingHeroSearch.svelte';
	import LandingQuickDateStrip from '#lib/components/landing/LandingQuickDateStrip.svelte';
	import LandingTripResults from '#lib/components/landing/LandingTripResults.svelte';
	import LandingPopularRoutes from '#lib/components/landing/LandingPopularRoutes.svelte';
	import LandingModesAndTrust from '#lib/components/landing/LandingModesAndTrust.svelte';
	import LandingFaqAndDirectory from '#lib/components/landing/LandingFaqAndDirectory.svelte';

	interface Props {
		data: PageData;
	}

	let { data }: Props = $props();

	let origin = $state('');
	let destination = $state('');
	let date = $state('');
	let mode = $state('');
	let passengers = $state(1);
	let sort = $state('departure_asc');
	let timeWindow = $state('');
	let seatClass = $state('');

	$effect(() => {
		origin = data.filters.origin;
		destination = data.filters.destination;
		date = data.filters.date;
		mode = data.filters.mode;
		passengers = Math.max(1, Number.parseInt(data.filters.passengers || '1', 10) || 1);
		sort = data.filters.sort || 'departure_asc';
		timeWindow = data.filters.timeWindow || '';
		seatClass = data.filters.seatClass || '';
	});

	const activeFilterChips = $derived.by(() => {
		const chips: Array<{ key: string; label: string; removeHref: string }> = [];
		const makeHref = (omit: string) => {
			const params = new URLSearchParams();
			if (omit !== 'origin' && data.filters.origin) params.set('origin', data.filters.origin);
			if (omit !== 'destination' && data.filters.destination)
				params.set('destination', data.filters.destination);
			if (omit !== 'date' && data.hasExplicitDate && data.filters.date)
				params.set('date', data.filters.date);
			if (omit !== 'mode' && data.filters.mode) params.set('mode', data.filters.mode);
			if (omit !== 'passengers' && Number(data.filters.passengers) > 1)
				params.set('passengers', data.filters.passengers);
			if (omit !== 'sort' && data.filters.sort && data.filters.sort !== 'departure_asc')
				params.set('sort', data.filters.sort);
			if (omit !== 'timeWindow' && data.filters.timeWindow)
				params.set('timeWindow', data.filters.timeWindow);
			if (omit !== 'seatClass' && data.filters.seatClass)
				params.set('seatClass', data.filters.seatClass);
			const qs = params.toString();
			return qs ? `/search?${qs}` : '/';
		};

		if (data.filters.origin) {
			const st = data.stations.find((s) => s.id === data.filters.origin);
			if (st) {
				chips.push({
					key: 'origin',
					label: `${t(data.locale, 'search.origin')}: ${st.city} (${st.code})`,
					removeHref: makeHref('origin')
				});
			}
		}
		if (data.filters.destination) {
			const st = data.stations.find((s) => s.id === data.filters.destination);
			if (st) {
				chips.push({
					key: 'destination',
					label: `${t(data.locale, 'search.destination')}: ${st.city} (${st.code})`,
					removeHref: makeHref('destination')
				});
			}
		}
		if (data.hasExplicitDate && data.filters.date) {
			chips.push({
				key: 'date',
				label: `${t(data.locale, 'search.date')}: ${data.filters.date}`,
				removeHref: makeHref('date')
			});
		}
		if (data.filters.mode) {
			chips.push({
				key: 'mode',
				label: t(data.locale, `mode.${data.filters.mode}`),
				removeHref: makeHref('mode')
			});
		}
		if (Number(data.filters.passengers) > 1) {
			chips.push({
				key: 'passengers',
				label: t(data.locale, 'search.chipMinSeats', { count: data.filters.passengers }),
				removeHref: makeHref('passengers')
			});
		}
		if (data.filters.timeWindow) {
			const keyMap: Record<string, string> = {
				morning: 'search.timeMorning',
				afternoon: 'search.timeAfternoon',
				evening: 'search.timeEvening',
				night: 'search.timeNight'
			};
			chips.push({
				key: 'timeWindow',
				label: t(data.locale, keyMap[data.filters.timeWindow] ?? 'search.timeAll'),
				removeHref: makeHref('timeWindow')
			});
		}
		if (data.filters.seatClass) {
			chips.push({
				key: 'seatClass',
				label: `${t(data.locale, 'search.seatClassLabel')}: ${t(data.locale, `seatClass.${data.filters.seatClass}`)}`,
				removeHref: makeHref('seatClass')
			});
		}
		if (data.filters.sort && data.filters.sort !== 'departure_asc') {
			const sortMap: Record<string, string> = {
				price_asc: 'search.sortPrice',
				duration_asc: 'search.sortDuration',
				seats_desc: 'search.sortSeats'
			};
			chips.push({
				key: 'sort',
				label: t(data.locale, sortMap[data.filters.sort] ?? 'search.sortDeparture'),
				removeHref: makeHref('sort')
			});
		}
		return chips;
	});

	function buildQuickDateHref(isoDate: string): string {
		const params = new URLSearchParams();
		if (origin) params.set('origin', origin);
		if (destination) params.set('destination', destination);
		if (isoDate) params.set('date', isoDate);
		if (mode) params.set('mode', mode);
		if (passengers > 1) params.set('passengers', String(passengers));
		if (sort && sort !== 'departure_asc') params.set('sort', sort);
		if (timeWindow) params.set('timeWindow', timeWindow);
		if (seatClass) params.set('seatClass', seatClass);
		const qs = params.toString();
		return qs ? `/search?${qs}` : '/';
	}
</script>

<svelte:head>
	<title>{t(data.locale, 'search.title')} — {t(data.locale, 'app.name')}</title>
	<meta name="description" content={t(data.locale, 'seo.homeDescription')} />
	<meta property="og:type" content="website" />
	<meta property="og:title" content="{t(data.locale, 'app.name')} — {t(data.locale, 'search.heroHeadline')}" />
	<meta property="og:description" content={t(data.locale, 'seo.homeDescription')} />
	<meta property="og:image" content="/images/hero/slide-1-1600.webp" />
	<link
		rel="preload"
		as="image"
		href="/images/hero/slide-1-1600.webp"
		imagesrcset="/images/hero/slide-1-768.webp 768w, /images/hero/slide-1-1600.webp 1600w"
		imagesizes="100vw"
		type="image/webp"
		fetchpriority="high"
	/>
</svelte:head>

<div>
	<LandingHeroSearch
		locale={data.locale}
		stations={data.stations}
		maxSeatsPerBooking={data.maxSeatsPerBooking}
		bind:origin
		bind:destination
		bind:date
		bind:mode
		bind:passengers
		{sort}
		{timeWindow}
		{seatClass}
	/>

	<div class="mx-auto mt-8 max-w-6xl space-y-8 px-4">
	<LandingQuickDateStrip
		locale={data.locale}
		hasExplicitDate={data.hasExplicitDate}
		selectedDate={data.filters.date}
		quickDates={data.quickDates}
		{buildQuickDateHref}
	/>

	<LandingTripResults
		locale={data.locale}
		timeZone={data.timeZone}
		results={data.results}
		filters={data.filters}
		{origin}
		{destination}
		{date}
		{mode}
		{passengers}
		bind:sort
		bind:timeWindow
		bind:seatClass
		{activeFilterChips}
	/>

	<LandingPopularRoutes locale={data.locale} popularRoutes={data.popularRoutes} />

	<LandingModesAndTrust
		locale={data.locale}
		operatorName={data.operatorName}
		bankName={data.bankName}
		maxSeatsPerBooking={data.maxSeatsPerBooking}
		holdMinutes={data.holdMinutes}
		cancellationCutoffHours={data.cancellationCutoffHours}
		refundPercent={data.refundPercent}
		modeSummaries={data.modeSummaries}
	/>

	<LandingFaqAndDirectory
		locale={data.locale}
		maxSeatsPerBooking={data.maxSeatsPerBooking}
		holdMinutes={data.holdMinutes}
		cancellationCutoffHours={data.cancellationCutoffHours}
		refundPercent={data.refundPercent}
		popularRoutes={data.popularRoutes}
		stations={data.stations}
	/>
	</div>
</div>

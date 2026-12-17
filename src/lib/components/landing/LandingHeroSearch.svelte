<!-- Copyright (C) 2026 Transport Reservation Contributors -->
<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->

<script lang="ts">
	import {
		ArrowLeftRight,
		Bus,
		CarFront,
		Compass,
		Minus,
		Plus,
		Ship,
		TrainFront,
		Users
	} from '@lucide/svelte';
	import type { Locale, Station } from '#lib/domain/types.ts';
	import { t } from '#lib/i18n/index.ts';

	interface Props {
		locale: Locale;
		stations: Station[];
		maxSeatsPerBooking: number;
		origin: string;
		destination: string;
		date: string;
		mode: string;
		passengers: number;
		sort: string;
		timeWindow: string;
		seatClass: string;
	}

	let {
		locale,
		stations,
		maxSeatsPerBooking,
		origin = $bindable(),
		destination = $bindable(),
		date = $bindable(),
		mode = $bindable(),
		passengers = $bindable(),
		sort,
		timeWindow,
		seatClass
	}: Props = $props();

	interface HeroSlide {
		id: number;
		src1600: string;
		src768: string;
		altKey: string;
	}

	const heroSlides: readonly HeroSlide[] = [
		{
			id: 1,
			src1600: '/images/hero/slide-1-1600.webp',
			src768: '/images/hero/slide-1-768.webp',
			altKey: 'search.heroSlide1Alt'
		},
		{
			id: 2,
			src1600: '/images/hero/slide-2-1600.webp',
			src768: '/images/hero/slide-2-768.webp',
			altKey: 'search.heroSlide2Alt'
		},
		{
			id: 3,
			src1600: '/images/hero/slide-3-1600.webp',
			src768: '/images/hero/slide-3-768.webp',
			altKey: 'search.heroSlide3Alt'
		},
		{
			id: 4,
			src1600: '/images/hero/slide-4-1600.webp',
			src768: '/images/hero/slide-4-768.webp',
			altKey: 'search.heroSlide4Alt'
		}
	];

	const SLIDE_INTERVAL_MS = 6000;
	let activeSlide = $state(0);
	let prefersReducedMotion = $state(false);
	let secondarySlidesReady = $state(false);

	$effect(() => {
		if (typeof window === 'undefined') return;
		const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
		prefersReducedMotion = mq.matches;
		const onMotionChange = (e: MediaQueryListEvent) => {
			prefersReducedMotion = e.matches;
		};
		mq.addEventListener('change', onMotionChange);

		// Defer mounting secondary slides slightly so Slide 1 gets 100% of initial LCP bandwidth
		const readyTimer = window.setTimeout(() => {
			secondarySlidesReady = true;
		}, 1200);

		return () => {
			mq.removeEventListener('change', onMotionChange);
			window.clearTimeout(readyTimer);
		};
	});

	$effect(() => {
		if (typeof window === 'undefined') return;
		if (prefersReducedMotion) return;

		const timer = window.setInterval(() => {
			if (document.visibilityState === 'visible') {
				activeSlide = (activeSlide + 1) % heroSlides.length;
			}
		}, SLIDE_INTERVAL_MS);

		return () => {
			window.clearInterval(timer);
		};
	});

	const modes = ['', 'bus', 'shuttle', 'train', 'ferry'] as const;
	const sameStation = $derived(Boolean(origin && destination && origin === destination));
	const atMaxPassengers = $derived(passengers >= maxSeatsPerBooking);

	function swapStations() {
		const prevOrigin = origin;
		origin = destination;
		destination = prevOrigin;
	}

	function adjustPassengers(delta: number) {
		passengers = Math.max(1, Math.min(maxSeatsPerBooking, passengers + delta));
	}
</script>

<section class="relative">
	<!-- Traveloka-Style Full-Bleed Authentic Multi-Photo Hero (Zero Indicator Clutter) -->
	<div
		aria-label={t(locale, 'search.heroSlideshowLabel')}
		class="relative min-h-[360px] w-full overflow-hidden bg-[#0B1F3A] sm:min-h-[430px] lg:min-h-[480px]"
	>
		{#each heroSlides as slide, idx (slide.id)}
			{#if idx === 0 || secondarySlidesReady || activeSlide === idx}
				<img
					src={slide.src1600}
					srcset="{slide.src768} 768w, {slide.src1600} 1600w"
					sizes="100vw"
					alt={t(locale, slide.altKey)}
					width="1600"
					height="900"
					loading={idx === 0 ? 'eager' : 'lazy'}
					fetchpriority={idx === 0 ? 'high' : 'low'}
					decoding="async"
					aria-hidden={activeSlide !== idx}
					class="absolute inset-0 h-full w-full object-cover object-center transition-opacity duration-1000 ease-in-out {activeSlide ===
					idx
						? 'z-[1] opacity-100'
						: 'z-0 opacity-0'}"
				/>
			{/if}
		{/each}

		<!-- Dual-layer atmospheric scrim preserving bright travel photography & WCAG AAA headline legibility -->
		<div
			class="pointer-events-none absolute inset-0 z-[2] bg-gradient-to-b from-[#071A33]/72 via-[#0B2545]/45 to-[#071A33]/82"
			aria-hidden="true"
		></div>
		<div
			class="pointer-events-none absolute inset-0 z-[2] bg-gradient-to-r from-[#071A33]/68 via-[#071A33]/20 to-transparent"
			aria-hidden="true"
		></div>

		<div
			class="relative z-[3] mx-auto flex min-h-[360px] max-w-6xl flex-col justify-center px-4 pt-8 pb-28 sm:min-h-[430px] sm:pt-12 sm:pb-36 lg:min-h-[480px] lg:pt-14 lg:pb-40"
		>
			<div class="max-w-2xl">
				<h1
					class="text-[1.875rem] font-bold leading-[1.15] tracking-tight text-white drop-shadow-sm sm:text-[2.5rem] lg:text-[2.875rem]"
				>
					{t(locale, 'search.heroHeadline')}
				</h1>
				<p class="mt-3 max-w-xl text-[0.9375rem] leading-relaxed text-white/95 sm:text-[1.0625rem]">
					{t(locale, 'app.tagline')}
				</p>
			</div>
		</div>
	</div>

	<!-- Floating Traveloka-Style Search Card overlapping Hero bottom edge -->
	<div class="relative z-10 mx-auto -mt-20 max-w-6xl px-4 sm:-mt-28">
		<div class="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-[0_12px_32px_rgba(15,23,42,0.12)]">
			<form method="GET" action="/search">
				<!-- Connected Traveloka Mode Tab Strip -->
				<div
					role="radiogroup"
					aria-label={t(locale, 'search.mode')}
					class="no-scrollbar flex flex-nowrap overflow-x-auto border-b border-slate-200 bg-[#F8FAFC] px-2 sm:px-4"
				>
					{#each modes as m (m)}
						<label
							class="relative flex min-h-[50px] shrink-0 cursor-pointer items-center gap-2 border-b-2 px-4 text-[0.875rem] font-semibold transition-colors {mode ===
							m
								? 'border-[#0066CC] bg-white text-[#0066CC]'
								: 'border-transparent text-[#475569] hover:text-[#0F172A]'}"
						>
							<input type="radio" name="mode" value={m} bind:group={mode} class="sr-only" />
							{#if m === ''}
								<Compass class="h-4 w-4" aria-hidden="true" />
							{:else if m === 'bus'}
								<Bus class="h-4 w-4" aria-hidden="true" />
							{:else if m === 'shuttle'}
								<CarFront class="h-4 w-4" aria-hidden="true" />
							{:else if m === 'train'}
								<TrainFront class="h-4 w-4" aria-hidden="true" />
							{:else}
								<Ship class="h-4 w-4" aria-hidden="true" />
							{/if}
							<span>{m === '' ? t(locale, 'common.all') : t(locale, `mode.${m}`)}</span>
						</label>
					{/each}
				</div>

				<div class="space-y-4 p-4 sm:p-6">
					<div class="grid grid-cols-1 items-end gap-3 md:grid-cols-[1fr_auto_1fr_1fr_auto_auto]">
						<label class="block">
							<span class="mb-1.5 block text-[0.8125rem] font-semibold text-[#334155]">
								{t(locale, 'search.origin')}
							</span>
							<select
								name="origin"
								bind:value={origin}
								class="min-h-[46px] w-full rounded-xl border border-slate-300 bg-[#F8FAFC] px-3 text-[0.9375rem] text-[#0F172A] transition-colors focus:border-[#0066CC] focus:bg-white focus:outline-none"
							>
								<option value="">{t(locale, 'common.all')}</option>
								{#each stations as st (st.id)}
									<option value={st.id}>{st.code} — {st.name} ({st.city})</option>
								{/each}
							</select>
						</label>

						<button
							type="button"
							onclick={swapStations}
							title={t(locale, 'search.swap')}
							aria-label={t(locale, 'search.swap')}
							class="flex h-[46px] w-full items-center justify-center rounded-full border border-slate-300 bg-white text-[#0066CC] shadow-xs transition-colors hover:border-[#0066CC] hover:bg-[#EFF6FF] hover:text-[#004C99] md:w-[46px]"
						>
							<ArrowLeftRight class="h-4 w-4" aria-hidden="true" />
						</button>

						<label class="block">
							<span class="mb-1.5 block text-[0.8125rem] font-semibold text-[#334155]">
								{t(locale, 'search.destination')}
							</span>
							<select
								name="destination"
								bind:value={destination}
								class="min-h-[46px] w-full rounded-xl border border-slate-300 bg-[#F8FAFC] px-3 text-[0.9375rem] text-[#0F172A] transition-colors focus:border-[#0066CC] focus:bg-white focus:outline-none"
							>
								<option value="">{t(locale, 'common.all')}</option>
								{#each stations as st (st.id)}
									<option value={st.id}>{st.code} — {st.name} ({st.city})</option>
								{/each}
							</select>
						</label>

						<label class="block">
							<span class="mb-1.5 flex items-baseline justify-between gap-2 text-[0.8125rem] font-semibold text-[#334155]">
								<span>{t(locale, 'search.date')}</span>
								<span class="text-[0.75rem] font-normal text-[#64748B]">
									{t(locale, 'search.dateOptional')}
								</span>
							</span>
							<input
								type="date"
								name="date"
								bind:value={date}
								class="min-h-[46px] w-full rounded-xl border border-slate-300 bg-[#F8FAFC] px-3 text-[0.9375rem] text-[#0F172A] transition-colors focus:border-[#0066CC] focus:bg-white focus:outline-none"
							/>
						</label>

						<div>
							<span class="mb-1.5 flex items-baseline justify-between gap-2 text-[0.8125rem] font-semibold text-[#334155]">
								<span>{t(locale, 'search.passengers')}</span>
								<span class="tabular-nums text-[0.75rem] font-medium text-[#0066CC]">
									{t(locale, 'search.maxSeatsShort', { max: maxSeatsPerBooking })}
								</span>
							</span>
							<input type="hidden" name="passengers" value={passengers} />
							<div
								class="inline-flex h-[46px] w-full items-center justify-between rounded-xl border border-slate-300 bg-[#F8FAFC] px-1.5 md:w-auto md:gap-1.5"
							>
								<button
									type="button"
									onclick={() => adjustPassengers(-1)}
									disabled={passengers <= 1}
									aria-label={t(locale, 'search.decreasePassengers')}
									class="flex h-9 w-9 items-center justify-center rounded-lg text-[#0F172A] transition-colors hover:bg-slate-200/70 disabled:cursor-not-allowed disabled:opacity-40"
								>
									<Minus class="h-4 w-4" aria-hidden="true" />
								</button>
								<span class="tabular-nums inline-flex items-center gap-1 px-1.5 text-[0.9375rem] font-semibold text-[#0F172A]">
									<Users class="h-4 w-4 text-[#0066CC]" aria-hidden="true" />
									{passengers}
								</span>
								<button
									type="button"
									onclick={() => adjustPassengers(1)}
									disabled={atMaxPassengers}
									aria-label={t(locale, 'search.increasePassengers')}
									class="flex h-9 w-9 items-center justify-center rounded-lg text-[#0F172A] transition-colors hover:bg-slate-200/70 disabled:cursor-not-allowed disabled:opacity-40"
								>
									<Plus class="h-4 w-4" aria-hidden="true" />
								</button>
							</div>
						</div>

						<button
							type="submit"
							disabled={sameStation}
							class="min-h-[46px] w-full rounded-xl bg-[#C2410C] px-6 text-[0.9375rem] font-semibold text-white shadow-sm transition-colors hover:bg-[#9A3412] disabled:cursor-not-allowed disabled:opacity-50 md:w-auto"
						>
							{t(locale, 'search.submit')}
						</button>
					</div>

					<input type="hidden" name="sort" value={sort} />
					<input type="hidden" name="timeWindow" value={timeWindow} />
					<input type="hidden" name="seatClass" value={seatClass} />

					{#if atMaxPassengers}
						<p role="status" class="rounded-xl bg-[#F2F2F7] px-3.5 py-2 text-[0.8125rem] text-[#52525B]">
							{t(locale, 'search.maxPassengersReached', { max: maxSeatsPerBooking })}
						</p>
					{/if}

					{#if sameStation}
						<p role="alert" class="text-[0.8125rem] font-medium text-rose-800">
							{t(locale, 'search.sameStationWarning')}
						</p>
					{/if}
				</div>
			</form>
		</div>
	</div>
</section>

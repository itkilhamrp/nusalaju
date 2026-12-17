<!-- Copyright (C) 2026 Transport Reservation Contributors -->
<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->

<script lang="ts">
	import { ArrowRight, BookOpen, ChevronDown, Headphones } from '@lucide/svelte';
	import type { Locale, Station } from '#lib/domain/types.ts';
	import type { PopularRouteCard } from '#lib/domain/landing.ts';
	import { formatIdr } from '#lib/domain/pricing.ts';
	import { t } from '#lib/i18n/index.ts';

	interface Props {
		locale: Locale;
		maxSeatsPerBooking: number;
		holdMinutes: number;
		cancellationCutoffHours: number;
		refundPercent: number;
		popularRoutes: PopularRouteCard[];
		stations: Station[];
	}

	let {
		locale,
		maxSeatsPerBooking,
		holdMinutes,
		cancellationCutoffHours,
		refundPercent,
		popularRoutes,
		stations
	}: Props = $props();

	let directoryTab = $state<'routes' | 'stations'>('routes');

	const faqItems = $derived([
		{
			q: t(locale, 'landing.faq1Q'),
			a: t(locale, 'landing.faq1A', { maxSeats: maxSeatsPerBooking })
		},
		{
			q: t(locale, 'landing.faq2Q'),
			a: t(locale, 'landing.faq2A', { holdMinutes })
		},
		{
			q: t(locale, 'landing.faq3Q'),
			a: t(locale, 'landing.faq3A')
		},
		{
			q: t(locale, 'landing.faq4Q'),
			a: t(locale, 'landing.faq4A')
		},
		{
			q: t(locale, 'landing.faq5Q'),
			a: t(locale, 'landing.faq5A', {
				cutoffHours: cancellationCutoffHours,
				refundPercent
			})
		}
	]);
</script>

<!-- Interactive Accordion FAQ (Zero-JS Native <details>/<summary>) -->
<section aria-labelledby="landing-faq-heading" class="space-y-4">
	<div class="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
		<div>
			<h2 id="landing-faq-heading" class="text-[1.25rem] font-bold tracking-tight text-[#111827]">
				{t(locale, 'landing.faqTitle')}
			</h2>
			<p class="mt-0.5 text-[0.875rem] text-[#52525B]">
				{t(locale, 'landing.faqSubtitle')}
			</p>
		</div>
		<div class="flex flex-wrap gap-2">
			<a
				href="/support"
				class="interactive-transition inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#0066CC] px-4 text-[0.8125rem] font-semibold text-white no-underline hover:bg-[#0052A3]"
			>
				<Headphones class="h-4 w-4" aria-hidden="true" />
				<span>{t(locale, 'nav.support')}</span>
			</a>
			<a
				href="/guide"
				class="interactive-transition inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#0066CC]/30 bg-white px-4 text-[0.8125rem] font-semibold text-[#0066CC] no-underline hover:border-[#0066CC] hover:bg-[#EFF6FF] hover:text-[#004C99]"
			>
				<BookOpen class="h-4 w-4" aria-hidden="true" />
				<span>{t(locale, 'landing.faqViewFullGuide')}</span>
			</a>
		</div>
	</div>

	<div class="divide-y divide-black/8 overflow-hidden rounded-2xl border border-black/10 bg-white">
		{#each faqItems as faq, idx (faq.q)}
			<details class="group p-4 sm:px-5" open={idx === 0}>
				<summary
					class="flex cursor-pointer list-none items-center justify-between gap-3 text-[0.9375rem] font-semibold text-[#111827]"
				>
					<span>{faq.q}</span>
					<ChevronDown
						class="h-4 w-4 shrink-0 text-[#52525B] transition-transform duration-200 group-open:rotate-180"
						aria-hidden="true"
					/>
				</summary>
				<p class="mt-2.5 text-[0.875rem] leading-relaxed text-[#52525B]">
					{faq.a}
				</p>
			</details>
		{/each}
	</div>
</section>

<!-- Tabbed Route & Terminal Directory -->
{#if popularRoutes.length > 0 || stations.length > 0}
	<section
		aria-labelledby="directory-heading"
		class="space-y-4 rounded-2xl border border-black/10 bg-white p-5 sm:p-6"
	>
		<div class="flex flex-col gap-3 border-b border-black/8 pb-4 sm:flex-row sm:items-end sm:justify-between">
			<div>
				<h2 id="directory-heading" class="text-[1.125rem] font-bold tracking-tight text-[#111827]">
					{t(locale, 'landing.directoryTitle')}
				</h2>
				<p class="mt-0.5 text-[0.8125rem] text-[#52525B]">
					{t(locale, 'landing.directorySubtitle')}
				</p>
			</div>

			<div class="inline-flex gap-1.5" role="tablist" aria-label={t(locale, 'landing.directoryTitle')}>
				<button
					type="button"
					role="tab"
					aria-selected={directoryTab === 'routes'}
					onclick={() => (directoryTab = 'routes')}
					class="interactive-transition min-h-[38px] rounded-xl border px-3.5 text-[0.8125rem] font-semibold {directoryTab ===
					'routes'
						? 'border-[#0066CC] bg-[#0066CC] text-white'
						: 'border-black/12 bg-white text-[#374151] hover:border-[#0066CC] hover:bg-[#EFF6FF] hover:text-[#004C99]'}"
				>
					{t(locale, 'landing.directoryTabRoutes')}
				</button>
				<button
					type="button"
					role="tab"
					aria-selected={directoryTab === 'stations'}
					onclick={() => (directoryTab = 'stations')}
					class="interactive-transition min-h-[38px] rounded-xl border px-3.5 text-[0.8125rem] font-semibold {directoryTab ===
					'stations'
						? 'border-[#0066CC] bg-[#0066CC] text-white'
						: 'border-black/12 bg-white text-[#374151] hover:border-[#0066CC] hover:bg-[#EFF6FF] hover:text-[#004C99]'}"
				>
					{t(locale, 'landing.directoryTabStations')}
				</button>
			</div>
		</div>

		{#if directoryTab === 'routes'}
			<div class="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
				{#each popularRoutes as route (route.key)}
					<a
						href={`/search?origin=${encodeURIComponent(route.originId)}&destination=${encodeURIComponent(route.destinationId)}&mode=${encodeURIComponent(route.transportMode)}`}
						class="interactive-transition flex items-center justify-between gap-2 rounded-xl border border-black/8 bg-[#F8FAFC] px-3.5 py-2.5 text-[0.8125rem] no-underline hover:border-[#0066CC] hover:bg-[#EFF6FF]"
					>
						<div class="min-w-0">
							<div class="truncate font-semibold text-[#111827]">
								{route.originCity} → {route.destinationCity}
							</div>
							<div class="text-[0.75rem] text-[#52525B]">
								{t(locale, `mode.${route.transportMode}`)} · {formatIdr(route.minPriceIdr, locale)}
							</div>
						</div>
						<ArrowRight class="h-3.5 w-3.5 shrink-0 text-[#0066CC]" aria-hidden="true" />
					</a>
				{/each}
			</div>
		{:else}
			<div class="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
				{#each stations as st (st.id)}
					<a
						href={`/search?origin=${encodeURIComponent(st.id)}`}
						class="interactive-transition flex items-center justify-between gap-2 rounded-xl border border-black/8 bg-[#F8FAFC] px-3.5 py-2.5 text-[0.8125rem] no-underline hover:border-[#0066CC] hover:bg-[#EFF6FF]"
					>
						<div class="min-w-0">
							<div class="truncate font-semibold text-[#111827]">
								{st.city} ({st.code})
							</div>
							<div class="truncate text-[0.75rem] text-[#52525B]">
								{st.name}
							</div>
						</div>
						<span class="sr-only">{t(locale, 'landing.directoryFromStation', { code: st.code })}</span>
						<ArrowRight class="h-3.5 w-3.5 shrink-0 text-[#0066CC]" aria-hidden="true" />
					</a>
				{/each}
			</div>
		{/if}
	</section>
{/if}

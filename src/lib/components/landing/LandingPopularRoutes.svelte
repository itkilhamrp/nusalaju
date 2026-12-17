<!-- Copyright (C) 2026 Transport Reservation Contributors -->
<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->

<script lang="ts">
	import { Clock } from '@lucide/svelte';
	import type { Locale, TransportMode } from '#lib/domain/types.ts';
	import { formatShortDuration, type PopularRouteCard } from '#lib/domain/landing.ts';
	import { formatIdr } from '#lib/domain/pricing.ts';
	import { t } from '#lib/i18n/index.ts';

	interface Props {
		locale: Locale;
		popularRoutes: PopularRouteCard[];
	}

	let { locale, popularRoutes }: Props = $props();
	let popularModeFilter = $state<'' | TransportMode>('');

	const availablePopularModes = $derived.by(() => {
		const present = new Set(popularRoutes.map((r) => r.transportMode));
		return (['bus', 'shuttle', 'train', 'ferry'] as const).filter((m) => present.has(m));
	});

	const filteredPopularRoutes = $derived(
		popularModeFilter === ''
			? popularRoutes
			: popularRoutes.filter((r) => r.transportMode === popularModeFilter)
	);
</script>

{#if popularRoutes.length > 0}
	<section aria-labelledby="popular-routes-heading" class="space-y-4 pt-2">
		<div class="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
			<div>
				<h2 id="popular-routes-heading" class="text-[1.25rem] font-bold tracking-tight text-[#111827]">
					{t(locale, 'search.popularRoutesTitle')}
				</h2>
				<p class="mt-0.5 text-[0.875rem] text-[#52525B]">
					{t(locale, 'search.popularRoutesSubtitle')}
				</p>
			</div>

			{#if availablePopularModes.length > 1}
				<div class="flex flex-wrap gap-1.5" role="tablist" aria-label={t(locale, 'search.mode')}>
					<button
						type="button"
						role="tab"
						aria-selected={popularModeFilter === ''}
						onclick={() => (popularModeFilter = '')}
						class="interactive-transition min-h-[36px] rounded-full border px-3.5 text-[0.8125rem] font-semibold {popularModeFilter ===
						''
							? 'border-[#0066CC] bg-[#0066CC] text-white'
							: 'border-black/12 bg-white text-[#374151] hover:border-[#0066CC] hover:bg-[#EFF6FF] hover:text-[#004C99]'}"
					>
						{t(locale, 'landing.allPopularModes')}
					</button>
					{#each availablePopularModes as m (m)}
						<button
							type="button"
							role="tab"
							aria-selected={popularModeFilter === m}
							onclick={() => (popularModeFilter = m)}
							class="interactive-transition min-h-[36px] rounded-full border px-3.5 text-[0.8125rem] font-semibold {popularModeFilter ===
							m
								? 'border-[#0066CC] bg-[#0066CC] text-white'
								: 'border-black/12 bg-white text-[#374151] hover:border-[#0066CC] hover:bg-[#EFF6FF] hover:text-[#004C99]'}"
						>
							{t(locale, `mode.${m}`)}
						</button>
					{/each}
				</div>
			{/if}
		</div>

		<div class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
			{#each filteredPopularRoutes as route (route.key)}
				<a
					href={`/search?origin=${encodeURIComponent(route.originId)}&destination=${encodeURIComponent(route.destinationId)}&mode=${encodeURIComponent(route.transportMode)}`}
					class="group interactive-transition flex flex-col overflow-hidden rounded-2xl border border-black/10 bg-white no-underline shadow-[0_1px_2px_rgba(0,0,0,0.03)] hover:border-[#0066CC] hover:shadow-md"
				>
					<div class="relative aspect-video overflow-hidden bg-[#E5E7EB]">
						<img
							src={route.destinationImageUrl || route.imageUrl}
							alt={`${route.originCity} — ${route.destinationCity} (${t(locale, `mode.${route.transportMode}`)})`}
							width="640"
							height="360"
							loading="lazy"
							decoding="async"
							class="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
						/>
						<div
							class="absolute inset-0 bg-gradient-to-t from-[#0B1F3A]/65 via-transparent to-transparent"
							aria-hidden="true"
						></div>
						<span
							class="absolute top-2.5 left-2.5 rounded-full bg-[#0B1F3A]/85 px-2.5 py-0.5 text-[0.75rem] font-semibold text-white"
						>
							{t(locale, `mode.${route.transportMode}`)}
						</span>
						<span class="absolute right-2.5 bottom-2 text-[0.75rem] font-bold tracking-wide text-white drop-shadow-xs">
							{route.destinationCity}
						</span>
					</div>
					<div class="flex flex-1 flex-col justify-between p-4">
						<div>
							<div class="text-[0.9375rem] font-bold text-[#111827] group-hover:text-[#0066CC]">
								{route.originCity} → {route.destinationCity}
							</div>
							<div class="tabular-nums mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[0.75rem] text-[#52525B]">
								<span class="inline-flex items-center gap-1">
									<Clock class="h-3.5 w-3.5 text-[#52525B]" aria-hidden="true" />
									± {formatShortDuration(route.minDurationMinutes, locale)}
								</span>
								<span>{t(locale, 'landing.tripCount', { count: route.tripCount })}</span>
							</div>
						</div>
						<div class="mt-3 flex items-baseline justify-between gap-2 border-t border-black/8 pt-2.5">
							<span class="text-[0.75rem] text-[#52525B]">{t(locale, 'search.fromPrice')}</span>
							<span class="tabular-nums text-[0.9375rem] font-bold text-[#C2410C]">
								{formatIdr(route.minPriceIdr, locale)}
							</span>
						</div>
					</div>
				</a>
			{/each}
		</div>
	</section>
{/if}

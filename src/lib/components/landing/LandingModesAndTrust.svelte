<!-- Copyright (C) 2026 Transport Reservation Contributors -->
<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->

<script lang="ts">
	import {
		Armchair,
		ArrowRight,
		Banknote,
		Building2,
		Headphones,
		QrCode,
		ShieldCheck
	} from '@lucide/svelte';
	import type { Locale, TransportMode } from '#lib/domain/types.ts';
	import type { TransportModeSummary } from '#lib/domain/landing.ts';
	import { formatIdr } from '#lib/domain/pricing.ts';
	import { t } from '#lib/i18n/index.ts';

	interface Props {
		locale: Locale;
		operatorName: string;
		bankName: string;
		maxSeatsPerBooking: number;
		holdMinutes: number;
		cancellationCutoffHours: number;
		refundPercent: number;
		modeSummaries: TransportModeSummary[];
	}

	let {
		locale,
		operatorName,
		bankName,
		maxSeatsPerBooking,
		holdMinutes,
		cancellationCutoffHours,
		refundPercent,
		modeSummaries
	}: Props = $props();

	const modeDescKeys: Record<TransportMode, string> = {
		bus: 'landing.modeDescBus',
		shuttle: 'landing.modeDescShuttle',
		train: 'landing.modeDescTrain',
		ferry: 'landing.modeDescFerry'
	};
</script>

<!-- 4-Column Visual Transport Mode Showcase -->
<section aria-labelledby="modes-showcase-heading" class="space-y-4">
	<div>
		<h2 id="modes-showcase-heading" class="text-[1.25rem] font-bold tracking-tight text-[#111827]">
			{t(locale, 'landing.modesTitle')}
		</h2>
		<p class="mt-0.5 text-[0.875rem] text-[#52525B]">
			{t(locale, 'landing.modesSubtitle')}
		</p>
	</div>

	<div class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
		{#each modeSummaries as item (item.mode)}
			<a
				href={`/search?mode=${encodeURIComponent(item.mode)}`}
				class="group interactive-transition flex flex-col overflow-hidden rounded-2xl border border-black/10 bg-white no-underline shadow-[0_1px_2px_rgba(0,0,0,0.03)] hover:border-[#0066CC] hover:shadow-md"
			>
				<div class="relative h-32 overflow-hidden bg-[#0B1F3A]">
					<img
						src={item.imageUrl}
						alt={t(locale, `mode.${item.mode}`)}
						width="640"
						height="360"
						loading="lazy"
						decoding="async"
						class="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
					/>
					<div
						class="absolute inset-0 bg-gradient-to-t from-[#0B1F3A]/85 via-[#0B1F3A]/25 to-transparent"
						aria-hidden="true"
					></div>
					<div class="absolute right-3 bottom-2.5 left-3 flex items-baseline justify-between gap-2 text-white">
						<span class="text-[1rem] font-bold">{t(locale, `mode.${item.mode}`)}</span>
						<span class="tabular-nums text-[0.75rem] font-medium text-white/95">
							{item.tripCount > 0
								? t(locale, 'landing.tripCount', { count: item.tripCount })
								: t(locale, 'landing.tripCountZero')}
						</span>
					</div>
				</div>
				<div class="flex flex-1 flex-col justify-between p-4">
					<p class="text-[0.8125rem] leading-relaxed text-[#52525B]">
						{t(locale, modeDescKeys[item.mode])}
					</p>
					<div class="mt-3 flex items-center justify-between gap-2 border-t border-black/8 pt-2.5">
						{#if item.minPriceIdr !== null}
							<span class="tabular-nums text-[0.8125rem] font-bold text-[#C2410C]">
								{t(locale, 'search.fromPrice')} {formatIdr(item.minPriceIdr, locale)}
							</span>
						{:else}
							<span class="text-[0.75rem] text-[#52525B]">—</span>
						{/if}
						<span class="inline-flex items-center gap-1 text-[0.8125rem] font-semibold text-[#0066CC]">
							{t(locale, 'landing.exploreMode')}
							<ArrowRight class="h-3.5 w-3.5" aria-hidden="true" />
						</span>
					</div>
				</div>
			</a>
		{/each}
	</div>
</section>

<!-- Trust Pillars, Official Payment Methods & Direct Customer Service Card -->
<section
	aria-labelledby="trust-payment-heading"
	class="grid grid-cols-1 gap-5 rounded-3xl border border-black/10 bg-white p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] sm:p-7 lg:grid-cols-12"
>
	<div class="space-y-4 lg:col-span-7">
		<div>
			<h2 id="trust-payment-heading" class="text-[1.25rem] font-bold tracking-tight text-[#111827]">
				{t(locale, 'landing.trustTitle', { operator: operatorName })}
			</h2>
			<p class="mt-1 text-[0.875rem] text-[#52525B]">
				{t(locale, 'landing.trustSubtitle')}
			</p>
		</div>

		<div class="grid grid-cols-1 gap-3.5 sm:grid-cols-3 lg:grid-cols-1">
			<div class="flex items-start gap-3.5 rounded-2xl border border-black/8 bg-[#F8FAFC] p-4">
				<div class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#0066CC]">
					<Armchair class="h-5 w-5" aria-hidden="true" />
				</div>
				<div>
					<h3 class="text-[0.9375rem] font-semibold text-[#111827]">
						{t(locale, 'landing.trust1Title')}
					</h3>
					<p class="mt-0.5 text-[0.8125rem] leading-relaxed text-[#52525B]">
						{t(locale, 'landing.trust1Body', { maxSeats: maxSeatsPerBooking })}
					</p>
				</div>
			</div>

			<div class="flex items-start gap-3.5 rounded-2xl border border-black/8 bg-[#F8FAFC] p-4">
				<div class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#0066CC]">
					<QrCode class="h-5 w-5" aria-hidden="true" />
				</div>
				<div>
					<h3 class="text-[0.9375rem] font-semibold text-[#111827]">
						{t(locale, 'landing.trust2Title')}
					</h3>
					<p class="mt-0.5 text-[0.8125rem] leading-relaxed text-[#52525B]">
						{t(locale, 'landing.trust2Body')}
					</p>
				</div>
			</div>

			<div class="flex items-start gap-3.5 rounded-2xl border border-black/8 bg-[#F8FAFC] p-4">
				<div class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#0066CC]">
					<ShieldCheck class="h-5 w-5" aria-hidden="true" />
				</div>
				<div>
					<h3 class="text-[0.9375rem] font-semibold text-[#111827]">
						{t(locale, 'landing.trust3Title')}
					</h3>
					<p class="mt-0.5 text-[0.8125rem] leading-relaxed text-[#52525B]">
						{t(locale, 'landing.trust3Body', {
							cutoffHours: cancellationCutoffHours,
							refundPercent
						})}
					</p>
				</div>
			</div>
		</div>
	</div>

	<div class="flex flex-col justify-between space-y-4 rounded-2xl border border-[#0066CC]/15 bg-[#F2F6FC] p-5 lg:col-span-5">
		<div class="space-y-4">
			<div>
				<h3 class="text-[1.0625rem] font-bold text-[#111827]">
					{t(locale, 'landing.paymentTitle')}
				</h3>
				<p class="mt-0.5 text-[0.8125rem] text-[#52525B]">
					{t(locale, 'landing.paymentSubtitle')}
				</p>
			</div>

			<div class="space-y-3">
				<div class="rounded-xl border border-black/8 bg-white p-4">
					<div class="flex items-center gap-2.5">
						<Building2 class="h-4 w-4 text-[#0066CC]" aria-hidden="true" />
						<span class="text-[0.875rem] font-semibold text-[#111827]">
							{t(locale, 'landing.paymentBankTitle', { bankName })}
						</span>
					</div>
					<p class="mt-1.5 text-[0.8125rem] leading-relaxed text-[#52525B]">
						{t(locale, 'landing.paymentBankBody', { holdMinutes })}
					</p>
				</div>

				<div class="rounded-xl border border-black/8 bg-white p-4">
					<div class="flex items-center gap-2.5">
						<Banknote class="h-4 w-4 text-emerald-700" aria-hidden="true" />
						<span class="text-[0.875rem] font-semibold text-[#111827]">
							{t(locale, 'landing.paymentCashTitle')}
						</span>
					</div>
					<p class="mt-1.5 text-[0.8125rem] leading-relaxed text-[#52525B]">
						{t(locale, 'landing.paymentCashBody')}
					</p>
				</div>

				<a
					href="/support"
					class="interactive-transition flex items-center justify-between gap-3 rounded-xl border border-[#0066CC]/30 bg-white p-4 no-underline hover:border-[#0066CC] hover:bg-[#EFF6FF]"
				>
					<div class="flex items-center gap-2.5">
						<Headphones class="h-4 w-4 shrink-0 text-[#0066CC]" aria-hidden="true" />
						<div>
							<p class="text-[0.875rem] font-semibold text-[#111827]">{t(locale, 'support.pageTitle')}</p>
							<p class="text-[0.75rem] text-[#52525B]">{t(locale, 'support.popularTopicsSubtitle')}</p>
						</div>
					</div>
					<ArrowRight class="h-4 w-4 shrink-0 text-[#0066CC]" aria-hidden="true" />
				</a>
			</div>
		</div>

		<p class="rounded-xl bg-white/90 px-3.5 py-2.5 text-[0.75rem] font-medium text-[#374151]">
			{t(locale, 'landing.paymentSecurityNote')}
		</p>
	</div>
</section>

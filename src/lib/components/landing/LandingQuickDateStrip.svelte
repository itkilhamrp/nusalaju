<!-- Copyright (C) 2026 Transport Reservation Contributors -->
<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->

<script lang="ts">
	import type { Locale } from '#lib/domain/types.ts';
	import { t } from '#lib/i18n/index.ts';

	interface QuickDateItem {
		iso: string;
		shortDay: string;
		dateLabel: string;
	}

	interface Props {
		locale: Locale;
		hasExplicitDate: boolean;
		selectedDate: string;
		quickDates: QuickDateItem[];
		buildQuickDateHref: (isoDate: string) => string;
	}

	let { locale, hasExplicitDate, selectedDate, quickDates, buildQuickDateHref }: Props = $props();
</script>

<nav
	aria-label={t(locale, 'search.quickDateLabel')}
	class="no-scrollbar -mx-4 flex snap-x snap-mandatory scroll-px-4 gap-2 overflow-x-auto px-4 pb-1 md:mx-0 md:grid md:grid-cols-8 md:overflow-visible md:px-0 md:pb-0"
>
	<a
		href={buildQuickDateHref('')}
		aria-current={!hasExplicitDate ? 'date' : undefined}
		class="interactive-transition flex min-h-[54px] min-w-[104px] shrink-0 snap-start flex-col items-center justify-center rounded-xl border px-2.5 py-1.5 text-center no-underline md:min-w-0 {!hasExplicitDate
			? 'border-[#0066CC] bg-[#0066CC] text-white shadow-xs'
			: 'border-black/10 bg-white text-[#111827] hover:border-[#0066CC] hover:bg-[#EFF6FF]'}"
	>
		<span class="text-[0.8125rem] font-semibold leading-tight">{t(locale, 'search.allDates')}</span>
		<span class="text-[0.75rem] leading-tight {!hasExplicitDate ? 'text-white/95' : 'text-[#52525B]'}">
			{t(locale, 'search.allDatesSub')}
		</span>
	</a>

	{#each quickDates as qd (qd.iso)}
		{@const isSelected = hasExplicitDate && selectedDate === qd.iso}
		<a
			href={buildQuickDateHref(qd.iso)}
			aria-current={isSelected ? 'date' : undefined}
			class="interactive-transition flex min-h-[54px] min-w-[96px] shrink-0 snap-start flex-col items-center justify-center rounded-xl border px-2.5 py-1.5 text-center no-underline md:min-w-0 {isSelected
				? 'border-[#0066CC] bg-[#0066CC] text-white shadow-xs'
				: 'border-black/10 bg-white text-[#111827] hover:border-[#0066CC] hover:bg-[#EFF6FF]'}"
		>
			<span class="text-[0.8125rem] font-semibold leading-tight">{qd.shortDay}</span>
			<span
				class="tabular-nums text-[0.75rem] leading-tight {isSelected
					? 'text-white/95'
					: 'text-[#52525B]'}"
			>
				{qd.dateLabel}
			</span>
		</a>
	{/each}
</nav>

<!-- Copyright (C) 2026 Transport Reservation Contributors -->
<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->

<script lang="ts">
	import { ChevronRight, Clock } from '@lucide/svelte';
	import type { Locale } from '#lib/domain/types.ts';
	import { formatDuration, formatZonedTime } from '#lib/domain/time.ts';
	import { t } from '#lib/i18n/index.ts';

	interface StationSummary {
		city: string;
		code: string;
		name: string;
	}

	interface Props {
		departureAt: Date | string;
		arrivalAt: Date | string;
		originStation: StationSummary;
		destinationStation: StationSummary;
		timeZone: string;
		locale: Locale;
	}

	let { departureAt, arrivalAt, originStation, destinationStation, timeZone, locale }: Props =
		$props();

	const departureTime = $derived(formatZonedTime(departureAt, timeZone, locale));
	const arrivalTime = $derived(formatZonedTime(arrivalAt, timeZone, locale));
	const durationLabel = $derived(formatDuration(departureAt, arrivalAt, locale));
</script>

<!-- Mobile (< sm): Vertical Journey Timeline (Traveloka-style, prevents long terminal wrapping) -->
<div class="sm:hidden">
	<div class="grid grid-cols-[18px_1fr] gap-x-3">
		<!-- Origin row -->
		<div class="flex flex-col items-center pt-1">
			<span class="h-3 w-3 shrink-0 rounded-full bg-brand-primary ring-4 ring-brand-primary/15" aria-hidden="true"></span>
			<span class="my-1 w-[2px] flex-1 bg-brand-primary/35" aria-hidden="true"></span>
		</div>
		<div class="pb-2.5">
			<div class="flex items-baseline gap-2">
				<span class="tabular-nums text-[1.125rem] font-bold leading-tight text-[#111827]">
					{departureTime}
				</span>
				<span class="text-[0.75rem] font-medium text-[#52525B]">
					{t(locale, 'search.departLabel')}
				</span>
			</div>
			<div class="text-[0.875rem] font-semibold text-[#111827]">
				{originStation.city} ({originStation.code})
			</div>
			<div class="text-[0.8125rem] text-[#52525B]">{originStation.name}</div>
		</div>

		<!-- Duration & Non-stop row -->
		<div class="flex flex-col items-center">
			<span class="w-[2px] flex-1 bg-brand-primary/35" aria-hidden="true"></span>
		</div>
		<div class="pb-2.5">
			<span
				class="tabular-nums inline-flex items-center gap-1.5 rounded-lg bg-[#F2F2F7] px-2.5 py-1 text-[0.75rem] font-semibold text-[#111827]"
			>
				<Clock class="h-3.5 w-3.5 text-brand-primary" aria-hidden="true" />
				<span>{durationLabel}</span>
				<span class="text-[#52525B]" aria-hidden="true">·</span>
				<span class="font-medium text-[#52525B]">{t(locale, 'search.directTrip')}</span>
			</span>
		</div>

		<!-- Destination row -->
		<div class="flex flex-col items-center pt-1">
			<span class="h-3 w-3 shrink-0 rounded-full border-2 border-brand-primary bg-white ring-4 ring-brand-primary/10" aria-hidden="true"></span>
		</div>
		<div>
			<div class="flex items-baseline gap-2">
				<span class="tabular-nums text-[1.125rem] font-bold leading-tight text-[#111827]">
					{arrivalTime}
				</span>
				<span class="text-[0.75rem] font-medium text-[#52525B]">
					{t(locale, 'search.arriveEstLabel')}
				</span>
			</div>
			<div class="text-[0.875rem] font-semibold text-[#111827]">
				{destinationStation.city} ({destinationStation.code})
			</div>
			<div class="text-[0.8125rem] text-[#52525B]">{destinationStation.name}</div>
		</div>
	</div>
</div>

<!-- Desktop (sm+): Horizontal 3-Column Route Timeline -->
<div class="hidden sm:grid sm:grid-cols-[minmax(0,1fr)_minmax(140px,168px)_minmax(0,1fr)] sm:items-center sm:gap-4">
	<div class="min-w-0">
		<div class="text-[0.75rem] font-medium text-[#52525B]">{t(locale, 'search.departLabel')}</div>
		<div class="tabular-nums text-[1.25rem] font-bold leading-tight text-[#111827]">
			{departureTime}
		</div>
		<div class="mt-0.5 text-[0.875rem] font-semibold text-[#111827]">
			{originStation.city} ({originStation.code})
		</div>
		<div class="truncate text-[0.8125rem] text-[#52525B]" title={originStation.name}>
			{originStation.name}
		</div>
	</div>

	<div class="flex flex-col items-center text-center" aria-label={`${durationLabel}, ${t(locale, 'search.directTrip')}`}>
		<span
			class="tabular-nums inline-flex items-center gap-1 rounded-full bg-[#F2F2F7] px-2.5 py-0.5 text-[0.75rem] font-semibold text-[#111827]"
		>
			<Clock class="h-3.5 w-3.5 text-brand-primary" aria-hidden="true" />
			{durationLabel}
		</span>

		<div class="my-2 flex w-full items-center" aria-hidden="true">
			<span class="h-2.5 w-2.5 shrink-0 rounded-full bg-brand-primary"></span>
			<span class="h-[2px] flex-1 bg-brand-primary/45"></span>
			<ChevronRight class="-ml-1.5 h-4 w-4 shrink-0 text-brand-primary" strokeWidth={2.5} />
		</div>

		<span class="text-[0.75rem] font-medium text-[#52525B]">
			{t(locale, 'search.directTrip')}
		</span>
	</div>

	<div class="min-w-0 text-right">
		<div class="text-[0.75rem] font-medium text-[#52525B]">{t(locale, 'search.arriveEstLabel')}</div>
		<div class="tabular-nums text-[1.25rem] font-bold leading-tight text-[#111827]">
			{arrivalTime}
		</div>
		<div class="mt-0.5 text-[0.875rem] font-semibold text-[#111827]">
			{destinationStation.city} ({destinationStation.code})
		</div>
		<div class="truncate text-[0.8125rem] text-[#52525B]" title={destinationStation.name}>
			{destinationStation.name}
		</div>
	</div>
</div>

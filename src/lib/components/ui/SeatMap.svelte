<!-- Copyright (C) 2026 Transport Reservation Contributors -->
<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->

<script lang="ts">
	import { Ban, Check, Clock, Lock, Square } from '@lucide/svelte';
	import type { Locale, SeatClass, SeatDisplayState } from '#lib/domain/types.ts';
	import { formatIdr } from '#lib/domain/pricing.ts';
	import { t } from '#lib/i18n/index.ts';

	export interface SeatCell {
		id: string;
		seatLabel: string;
		rowNumber: number;
		columnNumber: number;
		seatClass: SeatClass;
		displayState: SeatDisplayState;
		priceIdr: number;
	}

	interface Props {
		rows: number;
		columns: number;
		aisleAfter: number | null;
		seats: SeatCell[];
		selectedIds: string[];
		maxSelectable: number;
		readonly?: boolean;
		locale: Locale;
		onToggle?: (seatId: string) => void;
	}

	let {
		rows,
		columns,
		aisleAfter,
		seats,
		selectedIds,
		maxSelectable,
		readonly = false,
		locale,
		onToggle
	}: Props = $props();

	const seatByPos = $derived.by(() => {
		const m = new Map<string, SeatCell>();
		for (const s of seats) m.set(`${s.rowNumber}:${s.columnNumber}`, s);
		return m;
	});

	const classLegend = $derived.by(() => {
		const map = new Map<SeatClass, number>();
		for (const s of seats) {
			if (!map.has(s.seatClass)) map.set(s.seatClass, s.priceIdr);
		}
		const order: SeatClass[] = ['executive', 'business', 'economy'];
		return order
			.filter((cls) => map.has(cls))
			.map((cls) => ({ seatClass: cls, priceIdr: map.get(cls) ?? 0 }));
	});

	const selectedSet = $derived(new Set(selectedIds));
	const rowIndices = $derived(Array.from({ length: rows }, (_, i) => i + 1));
	const colIndices = $derived(Array.from({ length: columns }, (_, i) => i + 1));

	function effectiveState(seat: SeatCell): SeatDisplayState | 'selected' {
		if (selectedSet.has(seat.id) && seat.displayState === 'available') return 'selected';
		return seat.displayState;
	}

	function classDotColor(seatClass: SeatClass): string {
		switch (seatClass) {
			case 'executive':
				return 'bg-indigo-600';
			case 'business':
				return 'bg-teal-600';
			case 'economy':
				return 'bg-slate-400';
		}
	}

	function cellClasses(state: SeatDisplayState | 'selected', seatClass: SeatClass): string {
		switch (state) {
			case 'selected':
				return 'border-[#0066CC] bg-[#0066CC] text-white shadow-xs';
			case 'available': {
				if (seatClass === 'executive') {
					return 'border-indigo-200 bg-white text-[#111827] hover:border-[#0066CC] hover:bg-[#EFF6FF]';
				}
				if (seatClass === 'business') {
					return 'border-teal-200 bg-white text-[#111827] hover:border-[#0066CC] hover:bg-[#EFF6FF]';
				}
				return 'border-black/15 bg-white text-[#111827] hover:border-[#0066CC] hover:bg-[#EFF6FF]';
			}
			case 'held':
				return 'border-amber-300 bg-amber-50 text-amber-900 cursor-not-allowed';
			case 'sold':
				return 'border-slate-300 bg-slate-200 text-slate-600 cursor-not-allowed';
			case 'unavailable':
				return 'border-dashed border-slate-300 bg-slate-100 text-slate-600 cursor-not-allowed';
		}
	}

	function handleSelect(seat: SeatCell) {
		if (readonly || !onToggle) return;
		if (seat.displayState !== 'available') return;
		if (!selectedSet.has(seat.id) && selectedIds.length >= maxSelectable) return;
		onToggle(seat.id);
	}
</script>

<div class="space-y-4">
	<div class="flex flex-wrap items-center gap-x-4 gap-y-2 text-[0.8125rem] text-[#374151]">
		<span class="inline-flex items-center gap-1.5">
			<Square class="h-4 w-4 text-[#374151]" aria-hidden="true" />
			{t(locale, 'seat.available')}
		</span>
		<span class="inline-flex items-center gap-1.5">
			<Check class="h-4 w-4 text-[#0066CC]" aria-hidden="true" />
			{t(locale, 'seat.selected')}
		</span>
		<span class="inline-flex items-center gap-1.5">
			<Clock class="h-4 w-4 text-amber-700" aria-hidden="true" />
			{t(locale, 'seat.held')}
		</span>
		<span class="inline-flex items-center gap-1.5">
			<Lock class="h-4 w-4 text-slate-600" aria-hidden="true" />
			{t(locale, 'seat.sold')}
		</span>
		<span class="inline-flex items-center gap-1.5">
			<Ban class="h-4 w-4 text-slate-600" aria-hidden="true" />
			{t(locale, 'seat.unavailable')}
		</span>
	</div>

	{#if classLegend.length > 0}
		<div class="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-black/10 pt-3 text-[0.8125rem] text-[#374151]">
			<span class="font-medium text-[#6B7280]">{t(locale, 'seat.classLegend')}:</span>
			{#each classLegend as item (item.seatClass)}
				<span class="tabular-nums inline-flex items-center gap-1.5">
					<span class="h-2.5 w-2.5 rounded-full {classDotColor(item.seatClass)}" aria-hidden="true"></span>
					<span class="font-semibold text-[#111827]">{t(locale, `seatClass.${item.seatClass}`)}</span>
					<span class="text-[#4B5563]">({formatIdr(item.priceIdr, locale)})</span>
				</span>
			{/each}
		</div>
	{/if}

	<div class="overflow-x-auto rounded-2xl bg-[#F2F2F7] p-4">
		<div class="mb-3 rounded-xl bg-black/5 py-1.5 text-center text-[0.8125rem] font-medium text-[#4B5563]">
			{t(locale, 'seat.front')}
		</div>

		<div class="mx-auto flex w-fit flex-col gap-2">
			{#each rowIndices as r (r)}
				<div class="flex items-center gap-2">
					{#each colIndices as c (c)}
						{@const seat = seatByPos.get(`${r}:${c}`)}
						{#if seat}
							{@const st = effectiveState(seat)}
							<button
								type="button"
								disabled={readonly || seat.displayState !== 'available'}
								onclick={() => handleSelect(seat)}
								aria-pressed={st === 'selected'}
								title={`${seat.seatLabel} · ${t(locale, `seatClass.${seat.seatClass}`)} · ${formatIdr(seat.priceIdr, locale)}`}
								aria-label={`${seat.seatLabel} ${t(locale, `seatClass.${seat.seatClass}`)} ${t(locale, `seat.${st}`)} ${formatIdr(seat.priceIdr, locale)}`}
								class="interactive-transition tabular-nums flex min-h-[54px] min-w-[66px] flex-col items-center justify-center rounded-xl border px-1.5 py-1.5 text-[0.8125rem] font-semibold sm:min-w-[74px] {cellClasses(st, seat.seatClass)}"
							>
								<span class="flex items-center gap-1 leading-none">
									{#if st === 'selected'}
										<Check class="h-3.5 w-3.5" aria-hidden="true" />
									{:else if st === 'held'}
										<Clock class="h-3.5 w-3.5" aria-hidden="true" />
									{:else if st === 'sold'}
										<Lock class="h-3.5 w-3.5" aria-hidden="true" />
									{:else if st === 'unavailable'}
										<Ban class="h-3.5 w-3.5" aria-hidden="true" />
									{/if}
									<span>{seat.seatLabel}</span>
								</span>
								<span class="mt-1 text-[0.6875rem] leading-none font-normal {st === 'selected' ? 'text-white/90' : 'text-[#4B5563]'}">
									{t(locale, `seatClass.${seat.seatClass}`)}
								</span>
							</button>
						{:else}
							<div class="min-h-[54px] min-w-[66px] sm:min-w-[74px]"></div>
						{/if}

						{#if aisleAfter !== null && c === aisleAfter}
							<div
								aria-hidden="true"
								class="flex w-5 items-center justify-center text-[0.75rem] text-[#9CA3AF]"
							>
								·
							</div>
						{/if}
					{/each}
				</div>
			{/each}
		</div>
	</div>
</div>

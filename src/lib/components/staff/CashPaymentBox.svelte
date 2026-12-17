<!-- Copyright (C) 2026 Transport Reservation Contributors -->
<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->

<script lang="ts">
	import { AlertCircle, Banknote, CheckCircle2 } from '@lucide/svelte';
	import type { Locale } from '#lib/domain/types.ts';
	import { formatIdr } from '#lib/domain/pricing.ts';
	import {
		computeQuickCashNominals,
		evaluateCashPayment,
		formatCashDigits,
		parseCashInput,
		sanitizeCashDigits,
		type CashPaymentEvaluation
	} from '#lib/domain/cash-register.ts';

	interface Props {
		totalIdr: number;
		locale: Locale;
		tenderedDigits?: string;
		onEvaluationChange?: (evalResult: CashPaymentEvaluation) => void;
	}

	let {
		totalIdr,
		locale,
		tenderedDigits = $bindable(''),
		onEvaluationChange
	}: Props = $props();

	const ALLOWED_CONTROL_KEYS = new Set([
		'Backspace',
		'Delete',
		'Tab',
		'Enter',
		'Escape',
		'ArrowLeft',
		'ArrowRight',
		'Home',
		'End'
	]);

	const quickNominals = $derived(computeQuickCashNominals(totalIdr));
	const tenderedIdr = $derived(parseCashInput(tenderedDigits));
	const evaluation = $derived(evaluateCashPayment(totalIdr, tenderedIdr));
	const formattedValue = $derived(formatCashDigits(tenderedDigits));

	$effect(() => {
		onEvaluationChange?.(evaluation);
	});

	function handleKeydown(event: KeyboardEvent) {
		if (event.ctrlKey || event.metaKey || event.altKey) return;
		if (ALLOWED_CONTROL_KEYS.has(event.key)) return;
		if (event.key === 'Process' || event.key === 'Unidentified') return;
		if (!/^[0-9]$/.test(event.key)) {
			event.preventDefault();
		}
	}

	function handleInput(event: Event) {
		const target = event.currentTarget as HTMLInputElement;
		const clean = sanitizeCashDigits(target.value);
		tenderedDigits = clean;
		target.value = formatCashDigits(clean);
	}

	function selectQuickNominal(amount: number) {
		tenderedDigits = String(amount);
	}
</script>

<div class="space-y-3 border-t border-slate-200 pt-3">
	<div class="flex items-center justify-between gap-2">
		<span class="text-sm font-semibold text-slate-700">
			{locale === 'id' ? 'Total Tagihan Tunai' : 'Cash Total Due'}
		</span>
		<span class="tabular-nums text-lg font-bold text-[#C2410C]">
			{formatIdr(totalIdr, locale)}
		</span>
	</div>

	{#if totalIdr > 0}
		<input type="hidden" name="cashTenderedIdr" value={tenderedIdr ?? ''} />

		<div class="space-y-2.5 rounded-xl border border-slate-200 bg-[#F8FAFC] p-3.5">
			<div class="flex items-center justify-between gap-2">
				<label
					for="cashTendered"
					class="flex items-center gap-1.5 text-xs font-bold text-slate-800"
				>
					<Banknote class="h-4 w-4 text-[#0066CC]" aria-hidden="true" />
					<span>
						{locale === 'id'
							? 'Uang Tunai dari Penumpang'
							: 'Cash Received from Passenger'}
					</span>
				</label>
				{#if tenderedIdr !== null}
					<button
						type="button"
						onclick={() => (tenderedDigits = '')}
						class="text-[11px] font-semibold text-[#52525B] hover:text-[#111827] hover:underline"
					>
						{locale === 'id' ? 'Hapus' : 'Clear'}
					</button>
				{/if}
			</div>

			<!-- Quick Nominal Chips -->
			<div class="flex flex-wrap gap-1.5">
				{#each quickNominals as nominal, idx (nominal)}
					{@const isSelected = tenderedIdr === nominal}
					<button
						type="button"
						onclick={() => selectQuickNominal(nominal)}
						class="interactive-transition min-h-[32px] rounded-lg border px-2.5 py-1 text-xs font-semibold tabular-nums {isSelected
							? 'border-[#0066CC] bg-[#0066CC] text-white'
							: 'border-slate-200 bg-white text-slate-800 hover:border-[#0066CC] hover:bg-[#EFF6FF] hover:text-[#004C99]'}"
					>
						{#if idx === 0}
							{locale === 'id' ? 'Uang Pas' : 'Exact'} ({formatIdr(nominal, locale)})
						{:else}
							{formatIdr(nominal, locale)}
						{/if}
					</button>
				{/each}
			</div>

			<!-- Formatted Numeric-Only Cash Input -->
			<div class="relative">
				<span
					class="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-xs font-bold text-[#52525B]"
					aria-hidden="true"
				>
					Rp
				</span>
				<input
					id="cashTendered"
					type="text"
					inputmode="numeric"
					required
					value={formattedValue}
					onkeydown={handleKeydown}
					oninput={handleInput}
					placeholder={formatCashDigits(String(totalIdr))}
					aria-invalid={evaluation.status === 'insufficient' ? 'true' : undefined}
					class="tabular-nums min-h-[42px] w-full rounded-xl border border-slate-300 bg-white pr-3.5 pl-10 text-sm font-semibold text-slate-900"
				/>
			</div>

			<!-- Clear Real-Time Cash Status -->
			{#if evaluation.status === 'empty'}
				<p class="text-[11px] leading-relaxed text-[#52525B]">
					{locale === 'id'
						? 'Klik tombol Uang Pas atau masukkan nominal uang tunai yang diserahkan penumpang untuk menghitung kembalian.'
						: 'Click Exact or enter the cash amount handed over by the passenger to compute change.'}
				</p>
			{:else if evaluation.status === 'insufficient'}
				<div
					role="alert"
					class="flex items-center justify-between gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-800"
				>
					<span class="inline-flex items-center gap-1.5">
						<AlertCircle class="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
						<span>{locale === 'id' ? 'Kurang Bayar' : 'Insufficient Cash'}</span>
					</span>
					<span class="tabular-nums text-sm font-bold">
						-{formatIdr(evaluation.shortfallIdr, locale)}
					</span>
				</div>
			{:else if evaluation.status === 'exact'}
				<div
					class="flex items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800"
				>
					<span class="inline-flex items-center gap-1.5">
						<CheckCircle2 class="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
						<span>{locale === 'id' ? 'Uang Pas · Kembalian' : 'Exact Cash · Change'}</span>
					</span>
					<span class="tabular-nums text-sm font-bold">{formatIdr(0, locale)}</span>
				</div>
			{:else}
				<div
					class="flex items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800"
				>
					<span class="inline-flex items-center gap-1.5">
						<CheckCircle2 class="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
						<span>{locale === 'id' ? 'Kembalian Penumpang' : 'Passenger Change Due'}</span>
					</span>
					<span class="tabular-nums text-sm font-bold">
						{formatIdr(evaluation.changeIdr, locale)}
					</span>
				</div>
			{/if}
		</div>
	{/if}
</div>

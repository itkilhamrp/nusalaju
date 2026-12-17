<!-- Copyright (C) 2026 Transport Reservation Contributors -->
<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->

<script lang="ts">
	import { Check } from '@lucide/svelte';
	import type { Locale } from '#lib/domain/types.ts';
	import { t } from '#lib/i18n/index.ts';

	interface Props {
		currentStep: 1 | 2 | 3 | 4;
		locale: Locale;
	}

	let { currentStep, locale }: Props = $props();

	const steps = [
		{ num: 1, key: 'stepper.search' },
		{ num: 2, key: 'stepper.seats' },
		{ num: 3, key: 'stepper.passengers' },
		{ num: 4, key: 'stepper.payment' }
	] as const;
</script>

<nav
	aria-label={t(locale, 'stepper.ariaLabel')}
	class="no-print rounded-2xl border border-black/10 bg-white px-4 py-3"
>
	<ol class="grid grid-cols-4 gap-2">
		{#each steps as step (step.num)}
			{@const isDone = step.num < currentStep}
			{@const isActive = step.num === currentStep}
			<li
				aria-current={isActive ? 'step' : undefined}
				class="flex flex-col items-center gap-1.5 text-center sm:flex-row sm:justify-center sm:text-left"
			>
				<span
					class="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold tabular-nums {isDone
						? 'bg-emerald-700 text-white'
						: isActive
							? 'bg-brand-primary text-white'
							: 'bg-slate-200 text-slate-700'}"
				>
					{#if isDone}
						<Check class="h-3.5 w-3.5" aria-hidden="true" />
					{:else}
						{step.num}
					{/if}
				</span>
				<span
					class="text-[0.75rem] leading-tight sm:text-[0.8125rem] {isActive
						? 'font-semibold text-[#111827]'
						: isDone
							? 'font-medium text-emerald-800'
							: 'text-[#52525B]'}"
				>
					{t(locale, step.key)}
				</span>
			</li>
		{/each}
	</ol>
</nav>

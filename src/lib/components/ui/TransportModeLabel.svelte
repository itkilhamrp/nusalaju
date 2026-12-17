<!-- Copyright (C) 2026 Transport Reservation Contributors -->
<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->

<script lang="ts">
	import { Bus, CarFront, Ship, TrainFront } from '@lucide/svelte';
	import type { Locale, TransportMode } from '#lib/domain/types.ts';
	import { t } from '#lib/i18n/index.ts';

	interface Props {
		mode: TransportMode;
		locale: Locale;
		vehicleName?: string;
	}

	let { mode, locale, vehicleName }: Props = $props();
</script>

<span class="inline-flex items-center gap-1.5 text-[0.8125rem] font-semibold text-[#111827]">
	{#if mode === 'train'}
		<TrainFront class="h-4 w-4 shrink-0 text-brand-primary" aria-hidden="true" />
	{:else if mode === 'ferry'}
		<Ship class="h-4 w-4 shrink-0 text-brand-primary" aria-hidden="true" />
	{:else if mode === 'shuttle'}
		<CarFront class="h-4 w-4 shrink-0 text-brand-primary" aria-hidden="true" />
	{:else}
		<Bus class="h-4 w-4 shrink-0 text-brand-primary" aria-hidden="true" />
	{/if}
	<span>{t(locale, `mode.${mode}`)}</span>
	{#if vehicleName}
		<span class="font-normal text-[#52525B]">· {vehicleName}</span>
	{/if}
</span>

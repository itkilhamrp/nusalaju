<!-- Copyright (C) 2026 Transport Reservation Contributors -->
<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->

<script lang="ts">
	import type { Locale } from '#lib/domain/types.ts';
	import { t } from '#lib/i18n/index.ts';

	interface Props {
		expiresAtIso: string | Date;
		locale: Locale;
		serverNow?: number;
	}

	let { expiresAtIso, locale, serverNow }: Props = $props();
	let nowMs = $state(0);

	$effect(() => {
		nowMs = serverNow ?? Date.now();
		const timer = setInterval(() => {
			nowMs = Date.now();
		}, 1000);
		return () => clearInterval(timer);
	});

	const effectiveNow = $derived(nowMs || serverNow || 0);
	const remainingSec = $derived(
		effectiveNow === 0
			? 1
			: Math.max(0, Math.floor((new Date(expiresAtIso).getTime() - effectiveNow) / 1000))
	);

	const formatted = $derived.by(() => {
		const h = Math.floor(remainingSec / 3600);
		const m = Math.floor((remainingSec % 3600) / 60);
		const s = remainingSec % 60;
		const pad = (n: number) => String(n).padStart(2, '0');
		return h > 0 ? `${pad(h)}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
	});
</script>

{#if remainingSec > 0}
	<span class="tabular-nums font-semibold text-amber-800">{formatted}</span>
{:else}
	<span class="font-semibold text-rose-700">{t(locale, 'booking.holdExpiredLabel')}</span>
{/if}

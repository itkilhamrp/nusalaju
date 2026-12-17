<!-- Copyright (C) 2026 Transport Reservation Contributors -->
<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->

<script lang="ts">
	import type { Locale } from '#lib/domain/types.ts';
	import { t } from '#lib/i18n/index.ts';

	interface Props {
		status: string;
		locale: Locale;
	}

	let { status, locale }: Props = $props();

	const toneClass = $derived.by(() => {
		switch (status) {
			case 'confirmed':
			case 'verified':
			case 'scheduled':
			case 'refunded':
				return 'bg-emerald-50 text-emerald-800 border-emerald-200';
			case 'pending_payment':
			case 'awaiting_verification':
			case 'pending':
				return 'bg-amber-50 text-amber-800 border-amber-200';
			case 'cancelled':
			case 'rejected':
			case 'expired':
				return 'bg-rose-50 text-rose-800 border-rose-200';
			default:
				return 'bg-slate-100 text-slate-700 border-slate-200';
		}
	});
</script>

<span
	class="inline-flex items-center rounded-md border px-2 py-0.5 text-[0.8125rem] font-medium {toneClass}"
>
	{t(locale, `status.${status}`)}
</span>

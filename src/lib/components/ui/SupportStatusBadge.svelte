<!-- Copyright (C) 2026 Transport Reservation Contributors -->
<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->

<script lang="ts">
	import type { Locale } from '#lib/domain/types.ts';
	import type { SupportTicketStatus } from '#lib/domain/support.ts';
	import { t } from '#lib/i18n/index.ts';

	interface Props {
		status: SupportTicketStatus;
		locale: Locale;
	}

	let { status, locale }: Props = $props();

	const badgeClass = $derived.by(() => {
		switch (status) {
			case 'open':
				return 'border-amber-200 bg-amber-50 text-amber-900';
			case 'in_progress':
				return 'border-blue-200 bg-[#EFF6FF] text-[#004C99]';
			case 'resolved':
				return 'border-emerald-200 bg-emerald-50 text-emerald-900';
			case 'closed':
				return 'border-slate-200 bg-slate-100 text-slate-700';
		}
	});
</script>

<span
	class="inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold {badgeClass}"
>
	{t(locale, `support.status.${status}`)}
</span>

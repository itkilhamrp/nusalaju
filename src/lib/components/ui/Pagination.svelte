<!-- Copyright (C) 2026 Transport Reservation Contributors -->
<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->

<script lang="ts">
	import type { Locale } from '#lib/domain/types.ts';
	import { t } from '#lib/i18n/index.ts';

	interface Props {
		page: number;
		totalPages: number;
		basePath: string;
		query?: Record<string, string | undefined>;
		locale: Locale;
	}

	let { page, totalPages, basePath, query = {}, locale }: Props = $props();

	function buildHref(targetPage: number): string {
		const params = new URLSearchParams();
		for (const [k, v] of Object.entries(query)) {
			if (v) params.set(k, v);
		}
		params.set('page', String(targetPage));
		return `${basePath}?${params.toString()}`;
	}
</script>

{#if totalPages > 1}
	<nav
		aria-label="Pagination"
		class="mt-4 flex items-center justify-between gap-3 rounded-xl border border-black/10 bg-white px-4 py-3 text-[0.9375rem]"
	>
		{#if page > 1}
			<a
				href={buildHref(page - 1)}
				class="inline-flex min-h-[44px] items-center rounded-lg px-3 font-medium text-[#0066CC] no-underline hover:bg-[#EFF6FF]"
			>
				{t(locale, 'common.prev')}
			</a>
		{:else}
			<span class="inline-flex min-h-[44px] items-center px-3 text-[#9CA3AF]">
				{t(locale, 'common.prev')}
			</span>
		{/if}

		<span class="tabular-nums text-[0.875rem] text-[#4B5563]">
			{t(locale, 'common.pageOf', { page, total: totalPages })}
		</span>

		{#if page < totalPages}
			<a
				href={buildHref(page + 1)}
				class="inline-flex min-h-[44px] items-center rounded-lg px-3 font-medium text-[#0066CC] no-underline hover:bg-[#EFF6FF]"
			>
				{t(locale, 'common.next')}
			</a>
		{:else}
			<span class="inline-flex min-h-[44px] items-center px-3 text-[#9CA3AF]">
				{t(locale, 'common.next')}
			</span>
		{/if}
	</nav>
{/if}

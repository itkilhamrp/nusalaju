<!-- Copyright (C) 2026 Transport Reservation Contributors -->
<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->

<script lang="ts">
	import { page } from '$app/state';
	import { t } from '#lib/i18n/index.ts';
	import type { Locale, SafeUser } from '#lib/domain/types.ts';

	const locale = $derived(((page.data as { locale?: Locale })?.locale ?? 'id') as Locale);
	const user = $derived((page.data as { user?: SafeUser | null })?.user ?? null);
	const code = $derived(page.error?.code ?? 'INTERNAL');
	const homeHref = $derived(
		user?.role === 'admin' ? '/admin' : user?.role === 'staff' ? '/staff' : '/'
	);
</script>

<div class="mx-auto my-12 max-w-lg rounded-2xl border border-black/10 bg-white p-6 text-center shadow-xs">
	<h1 class="mb-2 text-[1.5rem] font-bold tracking-tight text-[#111827]">
		{page.status}
	</h1>
	<p class="mb-5 text-[0.9375rem] text-[#4B5563]">{t(locale, `error.${code}`)}</p>
	<a
		href={homeHref}
		class="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[#0066CC] px-5 text-[0.9375rem] font-semibold text-white no-underline transition-colors hover:bg-[#0052A3]"
	>
		{t(locale, 'common.back')}
	</a>
</div>

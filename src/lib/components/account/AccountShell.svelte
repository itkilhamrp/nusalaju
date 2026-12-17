<!-- Copyright (C) 2026 Transport Reservation Contributors -->
<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->

<script lang="ts">
	import type { Snippet } from 'svelte';
	import { KeyRound, LogOut, User } from '@lucide/svelte';
	import type { Locale, SafeUser } from '#lib/domain/types.ts';
	import { t } from '#lib/i18n/index.ts';

	interface Props {
		user: SafeUser;
		locale: Locale;
		activeTab: 'profile' | 'password';
		children: Snippet;
	}

	let { user, locale, activeTab, children }: Props = $props();

	const initials = $derived.by(() => {
		const parts = user.fullName.trim().split(/\s+/).filter(Boolean);
		if (parts.length === 0) return 'U';
		if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
		return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
	});

	const roleLabel = $derived(
		user.role === 'super_admin'
			? t(locale, 'account.roleSuperAdmin')
			: user.role === 'admin'
				? t(locale, 'account.roleAdmin')
				: user.role === 'staff'
					? t(locale, 'account.roleStaff')
					: t(locale, 'account.roleCustomer')
	);
</script>

<div class="mx-auto max-w-5xl py-2">
	<div class="grid grid-cols-1 gap-5 md:grid-cols-[270px_1fr] md:items-start">
		<!-- Account-Only Sidebar (Zero global nav duplication) -->
		<aside
			aria-label={t(locale, 'account.menuLabel')}
			class="rounded-2xl border border-black/10 bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)]"
		>
			<div class="flex items-center gap-3 border-b border-black/8 pb-4">
				<div
					class="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-brand-primary text-[0.9375rem] font-bold text-white"
					aria-hidden="true"
				>
					{initials}
				</div>
				<div class="min-w-0">
					<div class="truncate text-[0.9375rem] font-bold text-[#111827]">{user.fullName}</div>
					<div class="truncate text-[0.8125rem] text-[#52525B]">{user.email}</div>
					<div class="mt-0.5 text-[0.75rem] font-semibold text-brand-primary">{roleLabel}</div>
				</div>
			</div>

			<nav class="no-scrollbar mt-3 flex gap-1.5 overflow-x-auto pb-1 md:flex-col md:overflow-visible md:pb-0">
				<a
					href="/account"
					aria-current={activeTab === 'profile' ? 'page' : undefined}
					class="interactive-transition flex min-h-[44px] shrink-0 items-center gap-2.5 rounded-xl px-3.5 text-[0.875rem] font-semibold no-underline {activeTab ===
					'profile'
						? 'bg-brand-primary/10 text-brand-primary'
						: 'text-[#374151] hover:bg-black/5'}"
				>
					<User class="h-4 w-4 shrink-0" aria-hidden="true" />
					<span>{t(locale, 'account.tabProfile')}</span>
				</a>

				<a
					href="/account/password"
					aria-current={activeTab === 'password' ? 'page' : undefined}
					class="interactive-transition flex min-h-[44px] shrink-0 items-center gap-2.5 rounded-xl px-3.5 text-[0.875rem] font-semibold no-underline {activeTab ===
					'password'
						? 'bg-brand-primary/10 text-brand-primary'
						: 'text-[#374151] hover:bg-black/5'}"
				>
					<KeyRound class="h-4 w-4 shrink-0" aria-hidden="true" />
					<span>{t(locale, 'account.tabSecurity')}</span>
				</a>
			</nav>

			<form method="POST" action="/logout" class="mt-3 border-t border-black/8 pt-3">
				<button
					type="submit"
					class="interactive-transition flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 text-[0.875rem] font-semibold text-rose-700 hover:bg-rose-100 md:justify-start"
				>
					<LogOut class="h-4 w-4 shrink-0" aria-hidden="true" />
					<span>{t(locale, 'nav.logout')}</span>
				</button>
			</form>
		</aside>

		<!-- Main Account Panel -->
		<div class="min-w-0">
			{@render children()}
		</div>
	</div>
</div>

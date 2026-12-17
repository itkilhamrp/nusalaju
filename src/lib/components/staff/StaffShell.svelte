<!-- Copyright (C) 2026 Transport Reservation Contributors -->
<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->

<script lang="ts">
	import type { Snippet } from 'svelte';
	import {
		ClipboardCheck,
		CreditCard,
		Headphones,
		LayoutDashboard,
		QrCode,
		Search
	} from '@lucide/svelte';
	import type { Locale, UserRole } from '#lib/domain/types.ts';

	interface Props {
		locale: Locale;
		activePath: string;
		title: string;
		subtitle?: string;
		userRole?: UserRole;
		pendingVerifications?: number;
		headerAction?: Snippet;
		children: Snippet;
	}

	let {
		locale,
		activePath,
		title,
		subtitle,
		userRole,
		pendingVerifications,
		headerAction,
		children
	}: Props = $props();

	const items = $derived([
		{
			href: '/staff',
			label: locale === 'id' ? 'Beranda Loket' : 'Counter Home',
			icon: LayoutDashboard,
			exact: true,
			badge: undefined as number | undefined
		},
		{
			href: '/staff/counter',
			label: locale === 'id' ? 'Jual Tiket Tunai' : 'Walk-in Cash Sale',
			icon: CreditCard,
			exact: false,
			badge: undefined as number | undefined
		},
		{
			href: '/staff/verifications',
			label: locale === 'id' ? 'Verifikasi Transfer' : 'Verify Transfers',
			icon: ClipboardCheck,
			exact: false,
			badge: pendingVerifications && pendingVerifications > 0 ? pendingVerifications : undefined
		},
		{
			href: '/staff/check-in',
			label: locale === 'id' ? 'Check-In & QR' : 'Check-In & QR',
			icon: QrCode,
			exact: false,
			badge: undefined as number | undefined
		},
		{
			href: '/staff/bookings',
			label: locale === 'id' ? 'Cari Pesanan & Refund' : 'Bookings & Refunds',
			icon: Search,
			exact: false,
			badge: undefined as number | undefined
		},
		{
			href: '/staff/support',
			label: locale === 'id' ? 'Layanan CS' : 'Support Desk',
			icon: Headphones,
			exact: false,
			badge: undefined as number | undefined
		}
	]);

	// For staff on mobile (<md), /staff, /counter, /verifications, /check-in are already in bottom Tabbar.
	// Show the full pill bar on tablet (md..lg) and for admin on mobile, or only non-tabbar items on staff mobile.
	const mobileItems = $derived(
		userRole === 'staff'
			? items.filter((it) => it.href === '/staff/bookings' || it.href === '/staff/support')
			: items
	);

	function isActive(href: string, exact: boolean): boolean {
		if (exact) return activePath === href;
		return activePath === href || activePath.startsWith(`${href}/`);
	}
</script>

<div class="mx-auto max-w-7xl px-4 py-6 sm:px-6 print:max-w-none print:p-0">
	<!-- Mobile (<md) non-duplicate quick links -->
	{#if mobileItems.length > 0}
		<nav
			aria-label={locale === 'id' ? 'Navigasi Operasional Loket' : 'Staff Operations Navigation'}
			class="no-print no-scrollbar mb-5 flex gap-2 overflow-x-auto pb-1 md:hidden print:hidden"
		>
			{#each mobileItems as item (item.href)}
				{@const Icon = item.icon}
				{@const active = isActive(item.href, item.exact)}
				<a
					href={item.href}
					aria-current={active ? 'page' : undefined}
					class="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold no-underline transition-colors {active
						? 'border-[#0066CC] bg-[#0066CC] text-white'
						: 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'}"
				>
					<Icon class="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
					<span>{item.label}</span>
					{#if item.badge}
						<span
							class="tabular-nums rounded-full px-1.5 py-0.5 text-[11px] font-bold {active
								? 'bg-white/20 text-white'
								: 'bg-amber-100 text-amber-800'}"
						>
							{item.badge}
						</span>
					{/if}
				</a>
			{/each}
		</nav>
	{/if}

	<!-- Tablet (md..lg) Horizontal Navigation -->
	<nav
		aria-label={locale === 'id' ? 'Navigasi Operasional Loket' : 'Staff Operations Navigation'}
		class="no-print no-scrollbar mb-5 hidden gap-2 overflow-x-auto pb-1 md:flex lg:hidden print:hidden"
	>
		{#each items as item (item.href)}
			{@const Icon = item.icon}
			{@const active = isActive(item.href, item.exact)}
			<a
				href={item.href}
				aria-current={active ? 'page' : undefined}
				class="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold no-underline transition-colors {active
					? 'border-[#0066CC] bg-[#0066CC] text-white'
					: 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'}"
			>
				<Icon class="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
				<span>{item.label}</span>
				{#if item.badge}
					<span
						class="tabular-nums rounded-full px-1.5 py-0.5 text-[11px] font-bold {active
							? 'bg-white/20 text-white'
							: 'bg-amber-100 text-amber-800'}"
					>
						{item.badge}
					</span>
				{/if}
			</a>
		{/each}
	</nav>

	<div class="grid gap-6 lg:grid-cols-12 print:block">
		<!-- Desktop Left Sidebar -->
		<aside class="no-print hidden lg:col-span-3 lg:block print:hidden">
			<div class="sticky top-20 space-y-5 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
				<div class="border-b border-slate-100 pb-3">
					<p class="text-xs font-semibold text-[#0066CC]">
						{locale === 'id' ? 'Meja Operasional' : 'Operations Desk'}
					</p>
					<p class="text-base font-bold text-slate-900">
						{locale === 'id' ? 'Loket & Petugas' : 'Staff Counter'}
					</p>
				</div>

				<nav aria-label={locale === 'id' ? 'Menu Petugas Loket' : 'Staff Menu'} class="space-y-1">
					{#each items as item (item.href)}
						{@const Icon = item.icon}
						{@const active = isActive(item.href, item.exact)}
						<a
							href={item.href}
							aria-current={active ? 'page' : undefined}
							class="flex min-h-[42px] items-center justify-between gap-2 rounded-xl px-3 py-2 text-sm font-medium no-underline transition-colors {active
								? 'bg-[#0066CC]/10 font-semibold text-[#0066CC]'
								: 'text-slate-700 hover:bg-slate-50 hover:text-slate-900'}"
						>
							<span class="flex min-w-0 items-center gap-2.5">
								<Icon class="h-4 w-4 shrink-0" aria-hidden="true" />
								<span class="truncate">{item.label}</span>
							</span>
							{#if item.badge}
								<span class="tabular-nums rounded-full bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-800">
									{item.badge}
								</span>
							{/if}
						</a>
					{/each}
				</nav>
			</div>
		</aside>

		<!-- Main Workspace -->
		<div class="min-w-0 space-y-5 lg:col-span-9 print:w-full">
			<header class="no-print flex flex-wrap items-start justify-between gap-3 print:hidden">
				<div>
					<h1 class="text-2xl font-bold tracking-tight text-slate-900">{title}</h1>
					{#if subtitle}
						<p class="mt-1 text-sm text-slate-600">{subtitle}</p>
					{/if}
				</div>
				{#if headerAction}
					<div class="flex flex-wrap items-center gap-2">
						{@render headerAction()}
					</div>
				{/if}
			</header>

			{@render children()}
		</div>
	</div>
</div>

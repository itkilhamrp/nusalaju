<!-- Copyright (C) 2026 Transport Reservation Contributors -->
<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->

<script lang="ts">
	import type { Snippet } from 'svelte';
	import {
		Activity,
		Database,
		FileText,
		Gauge,
		ShieldAlert,
		ShieldCheck,
		Terminal,
		Users
	} from '@lucide/svelte';
	import type { Locale } from '#lib/domain/types.ts';

	interface Props {
		locale: Locale;
		activePath: string;
		title: string;
		subtitle?: string;
		headerAction?: Snippet;
		children: Snippet;
	}

	let { locale, activePath, title, subtitle, headerAction, children }: Props = $props();

	const navGroups = $derived([
		{
			label: locale === 'id' ? 'Infrastruktur' : 'Infrastructure',
			items: [
				{
					href: '/super-admin',
					label: locale === 'id' ? 'Ringkasan Sistem' : 'System Overview',
					icon: Gauge,
					exact: true
				},
				{
					href: '/super-admin/database',
					label: locale === 'id' ? 'Database & SQL' : 'Database & SQL',
					icon: Database,
					exact: false
				},
				{
					href: '/super-admin/traffic',
					label: locale === 'id' ? 'Trafik & Telemetri' : 'Traffic & Telemetry',
					icon: Activity,
					exact: false
				},
				{
					href: '/super-admin/shell',
					label: locale === 'id' ? 'Diagnostic Shell' : 'Diagnostic Shell',
					icon: Terminal,
					exact: false
				}
			]
		},
		{
			label: locale === 'id' ? 'Tata Kelola & Keamanan' : 'Governance & Security',
			items: [
				{
					href: '/super-admin/access',
					label: locale === 'id' ? 'Akses & Sesi Global' : 'Access & Sessions',
					icon: Users,
					exact: false
				},
				{
					href: '/super-admin/security',
					label: locale === 'id' ? 'Keamanan & Firewall' : 'Security & Firewall',
					icon: ShieldCheck,
					exact: false
				},
				{
					href: '/super-admin/audit',
					label: locale === 'id' ? 'Audit Keamanan' : 'Security Audit',
					icon: FileText,
					exact: false
				}
			]
		}
	]);

	const flatItems = $derived(navGroups.flatMap((g) => g.items));

	function isActive(href: string, exact: boolean): boolean {
		if (exact) return activePath === href;
		return activePath === href || activePath.startsWith(`${href}/`);
	}
</script>

<div class="mx-auto max-w-7xl px-4 py-6 sm:px-6">
	<!-- Mobile Horizontal Navigation -->
	<nav
		aria-label={locale === 'id' ? 'Navigasi Konsol Super Admin' : 'Super Admin Console Navigation'}
		class="no-scrollbar mb-5 flex gap-2 overflow-x-auto pb-1 lg:hidden"
	>
		{#each flatItems as item (item.href)}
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
			</a>
		{/each}
	</nav>

	<div class="grid gap-6 lg:grid-cols-12">
		<!-- Desktop Left Sidebar -->
		<aside class="hidden lg:col-span-3 lg:block">
			<div class="sticky top-20 space-y-5 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
				<div class="flex items-start gap-2.5 border-b border-slate-100 pb-3">
					<div class="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#0066CC]/10 text-[#0066CC]">
						<ShieldAlert class="h-4 w-4" aria-hidden="true" />
					</div>
					<div class="min-w-0">
						<p class="text-xs font-semibold text-[#0066CC]">
							{locale === 'id' ? 'Akses Akar Sistem' : 'Root System Console'}
						</p>
						<p class="text-base font-bold text-slate-900">Super Admin</p>
					</div>
				</div>

				<nav aria-label={locale === 'id' ? 'Menu Super Admin' : 'Super Admin Menu'} class="space-y-4">
					{#each navGroups as group (group.label)}
						<div class="space-y-1">
							<p class="px-2.5 text-[11px] font-semibold text-slate-500">{group.label}</p>
							{#each group.items as item (item.href)}
								{@const Icon = item.icon}
								{@const active = isActive(item.href, item.exact)}
								<a
									href={item.href}
									aria-current={active ? 'page' : undefined}
									class="flex min-h-[40px] items-center gap-2.5 rounded-xl px-2.5 py-2 text-sm font-medium no-underline transition-colors {active
										? 'bg-[#0066CC]/10 font-semibold text-[#0066CC]'
										: 'text-slate-700 hover:bg-slate-50 hover:text-slate-900'}"
								>
									<Icon class="h-4 w-4 shrink-0" aria-hidden="true" />
									<span class="truncate">{item.label}</span>
								</a>
							{/each}
						</div>
					{/each}
				</nav>
			</div>
		</aside>

		<!-- Main Workspace -->
		<div class="min-w-0 space-y-5 lg:col-span-9">
			<header class="flex flex-wrap items-start justify-between gap-3">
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

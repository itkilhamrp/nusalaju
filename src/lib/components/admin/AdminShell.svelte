<!-- Copyright (C) 2026 Transport Reservation Contributors -->
<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->

<script lang="ts">
	import type { Snippet } from 'svelte';
	import {
		Activity,
		BarChart3,
		Bus,
		CalendarClock,
		CalendarRange,
		FileText,
		LayoutDashboard,
		MapPin,
		Route,
		Settings,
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
			label: locale === 'id' ? 'Ringkasan' : 'Overview',
			items: [
				{
					href: '/admin',
					label: locale === 'id' ? 'Dasbor Admin' : 'Admin Dashboard',
					icon: LayoutDashboard,
					exact: true
				}
			]
		},
		{
			label: locale === 'id' ? 'Master Data' : 'Master Data',
			items: [
				{
					href: '/admin/stations',
					label: locale === 'id' ? 'Stasiun & Terminal' : 'Stations & Terminals',
					icon: MapPin,
					exact: false
				},
				{
					href: '/admin/routes',
					label: locale === 'id' ? 'Rute Perjalanan' : 'Routes',
					icon: Route,
					exact: false
				},
				{
					href: '/admin/vehicles',
					label: locale === 'id' ? 'Armada & Denah Kursi' : 'Fleet & Seat Maps',
					icon: Bus,
					exact: false
				}
			]
		},
		{
			label: locale === 'id' ? 'Jadwal & Layanan' : 'Schedules',
			items: [
				{
					href: '/admin/trips',
					label: locale === 'id' ? 'Jadwal Trip' : 'Trip Schedules',
					icon: CalendarClock,
					exact: true
				},
				{
					href: '/admin/trips/generate',
					label: locale === 'id' ? 'Generate Massal' : 'Bulk Generate',
					icon: CalendarRange,
					exact: false
				}
			]
		},
		{
			label: locale === 'id' ? 'Kontrol & Sistem' : 'Controls & System',
			items: [
				{
					href: '/admin/users',
					label: locale === 'id' ? 'Pengguna & Peran' : 'Users & Roles',
					icon: Users,
					exact: false
				},
				{
					href: '/admin/reports',
					label: locale === 'id' ? 'Laporan & CSV' : 'Reports & CSV',
					icon: BarChart3,
					exact: false
				},
				{
					href: '/admin/settings',
					label: locale === 'id' ? 'Pengaturan Bisnis' : 'Business Settings',
					icon: Settings,
					exact: false
				},
				{
					href: '/admin/audit-logs',
					label: locale === 'id' ? 'Log Audit' : 'Audit Logs',
					icon: FileText,
					exact: false
				},
				{
					href: '/admin/cluster-health',
					label: locale === 'id' ? 'Klaster HA & Versi' : 'HA Cluster & Version',
					icon: Activity,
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
		aria-label={locale === 'id' ? 'Navigasi Panel Admin' : 'Admin Panel Navigation'}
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
				<div class="border-b border-slate-100 pb-3">
					<p class="text-xs font-semibold text-[#0066CC]">
						{locale === 'id' ? 'Extranet Operator' : 'Operator Back-Office'}
					</p>
					<p class="text-base font-bold text-slate-900">
						{locale === 'id' ? 'Panel Administrasi' : 'Administration Panel'}
					</p>
				</div>

				<nav aria-label={locale === 'id' ? 'Menu Administrasi' : 'Administration Menu'} class="space-y-4">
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

<!-- Copyright (C) 2026 Transport Reservation Contributors -->
<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->

<script lang="ts">
	import type { Snippet } from 'svelte';
	import { App, Tabbar, TabbarLink } from 'konsta/svelte';
	import {
		Activity,
		BookOpen,
		ClipboardCheck,
		Database,
		Gauge,
		Headphones,
		LayoutDashboard,
		QrCode,
		Search,
		ShieldCheck,
		Terminal,
		Ticket,
		User
	} from '@lucide/svelte';
	import type { Locale, SafeUser } from '#lib/domain/types.ts';
	import { t } from '#lib/i18n/index.ts';
	import BrandLogo from './BrandLogo.svelte';
	import LanguageSwitcher from './LanguageSwitcher.svelte';

	interface Props {
		user: SafeUser | null;
		locale: Locale;
		pathname: string;
		children: Snippet;
	}

	let { user, locale, pathname, children }: Props = $props();

	interface NavItem {
		href: string;
		labelKey: string;
		icon:
			| 'search'
			| 'guide'
			| 'support'
			| 'bookings'
			| 'account'
			| 'staff'
			| 'verifications'
			| 'checkin'
			| 'admin'
			| 'sa_system'
			| 'sa_db'
			| 'sa_traffic'
			| 'sa_shell';
	}

	// Mobile bottom tabbar items (4-5 thumb-friendly primary routes)
	const mobileTabItems = $derived.by((): NavItem[] => {
		if (!user) {
			return [
				{ href: '/', labelKey: 'nav.search', icon: 'search' },
				{ href: '/guide', labelKey: 'nav.guide', icon: 'guide' },
				{ href: '/support', labelKey: 'nav.support', icon: 'support' },
				{ href: '/login', labelKey: 'nav.login', icon: 'account' }
			];
		}
		if (user.role === 'super_admin') {
			return [
				{ href: '/super-admin', labelKey: 'nav.superAdminSystem', icon: 'sa_system' },
				{ href: '/super-admin/database', labelKey: 'nav.superAdminDb', icon: 'sa_db' },
				{ href: '/super-admin/traffic', labelKey: 'nav.superAdminTraffic', icon: 'sa_traffic' },
				{ href: '/super-admin/shell', labelKey: 'nav.superAdminShell', icon: 'sa_shell' },
				{ href: '/account', labelKey: 'nav.account', icon: 'account' }
			];
		}
		if (user.role === 'customer') {
			return [
				{ href: '/', labelKey: 'nav.search', icon: 'search' },
				{ href: '/bookings', labelKey: 'nav.bookings', icon: 'bookings' },
				{ href: '/support', labelKey: 'nav.support', icon: 'support' },
				{ href: '/guide', labelKey: 'nav.guide', icon: 'guide' },
				{ href: '/account', labelKey: 'nav.account', icon: 'account' }
			];
		}
		if (user.role === 'staff') {
			return [
				{ href: '/staff', labelKey: 'nav.staff', icon: 'staff' },
				{ href: '/staff/counter', labelKey: 'nav.counter', icon: 'bookings' },
				{ href: '/staff/verifications', labelKey: 'nav.verifications', icon: 'verifications' },
				{ href: '/staff/check-in', labelKey: 'nav.checkin', icon: 'checkin' },
				{ href: '/account', labelKey: 'nav.account', icon: 'account' }
			];
		}
		return [
			{ href: '/admin', labelKey: 'nav.admin', icon: 'admin' },
			{ href: '/staff', labelKey: 'nav.staff', icon: 'staff' },
			{ href: '/', labelKey: 'nav.search', icon: 'search' },
			{ href: '/account', labelKey: 'nav.account', icon: 'account' }
		];
	});

	// Desktop top navbar: workspace-level only (never duplicates AdminShell/StaffShell/SuperAdminShell/AccountShell sidebars)
	const desktopNavItems = $derived.by((): NavItem[] => {
		if (!user) {
			return [
				{ href: '/', labelKey: 'nav.search', icon: 'search' },
				{ href: '/guide', labelKey: 'nav.guide', icon: 'guide' },
				{ href: '/support', labelKey: 'nav.support', icon: 'support' }
			];
		}
		if (user.role === 'super_admin') {
			return [{ href: '/super-admin', labelKey: 'nav.superAdmin', icon: 'sa_system' }];
		}
		if (user.role === 'customer') {
			return [
				{ href: '/', labelKey: 'nav.search', icon: 'search' },
				{ href: '/bookings', labelKey: 'nav.bookings', icon: 'bookings' },
				{ href: '/guide', labelKey: 'nav.guide', icon: 'guide' },
				{ href: '/support', labelKey: 'nav.support', icon: 'support' }
			];
		}
		if (user.role === 'staff') {
			return [
				{ href: '/staff', labelKey: 'nav.staff', icon: 'staff' },
				{ href: '/', labelKey: 'nav.search', icon: 'search' },
				{ href: '/guide', labelKey: 'nav.guide', icon: 'guide' }
			];
		}
		return [
			{ href: '/admin', labelKey: 'nav.admin', icon: 'admin' },
			{ href: '/staff', labelKey: 'nav.staff', icon: 'staff' },
			{ href: '/', labelKey: 'nav.search', icon: 'search' },
			{ href: '/guide', labelKey: 'nav.guide', icon: 'guide' }
		];
	});

	const userInitials = $derived.by(() => {
		if (!user) return '';
		const parts = user.fullName.trim().split(/\s+/).filter(Boolean);
		if (parts.length === 0) return 'U';
		if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
		return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
	});

	const userFirstName = $derived.by(() => {
		if (!user) return '';
		return user.fullName.trim().split(/\s+/)[0] || user.fullName;
	});

	const brandHref = $derived(
		user?.role === 'super_admin'
			? '/super-admin'
			: user?.role === 'admin'
				? '/admin'
				: user?.role === 'staff'
					? '/staff'
					: '/'
	);

	function isActive(href: string): boolean {
		if (href === '/') return pathname === '/' || pathname.startsWith('/search') || pathname.startsWith('/trips');
		if (href === '/super-admin') return pathname === '/super-admin' || pathname.startsWith('/super-admin/');
		if (href === '/staff') return pathname === '/staff' || pathname.startsWith('/staff/');
		if (href === '/admin') return pathname === '/admin' || pathname.startsWith('/admin/');
		return pathname === href || pathname.startsWith(`${href}/`);
	}

	function isMobileTabActive(href: string): boolean {
		if (href === '/') return pathname === '/' || pathname.startsWith('/search');
		if (href === '/super-admin') return pathname === '/super-admin';
		if (href === '/staff') return pathname === '/staff' || (user?.role === 'admin' && pathname.startsWith('/staff/'));
		if (href === '/admin') return pathname === '/admin' || pathname.startsWith('/admin/');
		return pathname === href || pathname.startsWith(`${href}/`);
	}
</script>

<App theme="ios" dark={false} safeAreas={false}>
	<div class="flex min-h-screen flex-col bg-[#F2F2F7]">
		<a href="#main-content" class="skip-link no-print">
			{t(locale, 'a11y.skipToContent')}
		</a>

		<header
			class="no-print sticky top-0 z-30 border-b border-black/10 bg-white/95 backdrop-blur-xl"
		>
			<div class="mx-auto flex h-14 max-w-6xl items-center justify-between gap-2 px-4 sm:gap-4 md:h-16">
				<a href={brandHref} class="flex min-w-0 items-center no-underline">
					<BrandLogo variant="light" size="md" />
				</a>

				<nav aria-label={t(locale, 'a11y.primaryNav')} class="hidden items-center gap-1 md:flex">
					{#each desktopNavItems as item (item.href)}
						<a
							href={item.href}
							aria-current={isActive(item.href) ? 'page' : undefined}
							class="interactive-transition rounded-xl px-3 py-2 text-[0.9375rem] font-medium no-underline {isActive(
								item.href
							)
								? 'bg-brand-primary/10 font-semibold text-brand-primary'
								: 'text-[#374151] hover:bg-black/5'}"
						>
							{t(locale, item.labelKey)}
						</a>
					{/each}
				</nav>

				<div class="flex items-center gap-2">
					<LanguageSwitcher {locale} />

					{#if !user}
						<div class="hidden items-center gap-2 md:flex">
							<a
								href="/login"
								aria-current={isActive('/login') ? 'page' : undefined}
								class="interactive-transition inline-flex min-h-[40px] items-center rounded-xl border border-[#0066CC]/25 bg-[#EFF6FF] px-3.5 text-[0.875rem] font-semibold text-[#004C99] no-underline hover:bg-[#DBEAFE]"
							>
								{t(locale, 'nav.login')}
							</a>
							<a
								href="/register"
								aria-current={isActive('/register') ? 'page' : undefined}
								class="interactive-transition inline-flex min-h-[40px] items-center rounded-xl bg-brand-primary px-4 text-[0.875rem] font-semibold text-white no-underline hover:opacity-95"
							>
								{t(locale, 'nav.register')}
							</a>
						</div>
					{:else}
						<a
							href="/account"
							aria-current={isActive('/account') ? 'page' : undefined}
							class="interactive-transition hidden min-h-[40px] items-center gap-2 rounded-xl border px-2.5 py-1 text-[0.875rem] font-semibold no-underline md:inline-flex {isActive(
								'/account'
							)
								? 'border-brand-primary bg-brand-primary/10 text-brand-primary'
								: 'border-black/12 bg-white text-[#111827] hover:bg-black/5'}"
						>
							<span
								class="flex h-7 w-7 items-center justify-center rounded-full bg-brand-primary text-[0.75rem] font-bold text-white"
								aria-hidden="true"
							>
								{userInitials}
							</span>
							<span class="max-w-[110px] truncate">{userFirstName}</span>
						</a>
					{/if}
				</div>
			</div>
		</header>

		<main
			id="main-content"
			tabindex="-1"
			class={pathname === '/' || pathname === '/search'
				? 'w-full flex-1 pb-28 outline-none md:pb-12'
				: 'mx-auto w-full max-w-6xl flex-1 px-4 pt-5 pb-28 outline-none md:pb-12'}
		>
			{@render children()}
		</main>

		<!-- Traveloka-Inspired 4-Column Dark Navy Footer (#1C2930) -->
		<footer class="no-print bg-[#1C2930] pb-20 text-slate-200 md:pb-0">
			<div class="mx-auto max-w-6xl px-4 py-10">
				<div class="grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-4">
					<div class="space-y-3">
						<BrandLogo variant="dark" size="md" />
						<p class="max-w-xs text-[0.8125rem] leading-relaxed text-slate-300">
							{t(locale, 'footer.tagline')}
						</p>
						<div class="pt-1">
							<p class="mb-2 text-[0.75rem] font-semibold text-white">
								{locale === 'id' ? 'Metode Pembayaran Resmi' : 'Official Payment Methods'}
							</p>
							<div class="flex flex-wrap gap-2 text-[0.75rem] font-semibold text-[#111827]">
								<span class="rounded-lg bg-white px-2.5 py-1">
									{locale === 'id' ? 'Transfer Bank' : 'Bank Transfer'}
								</span>
								<span class="rounded-lg bg-white px-2.5 py-1">
									{locale === 'id' ? 'Loket Tunai' : 'Counter Cash'}
								</span>
							</div>
						</div>
					</div>

					<div class="space-y-2.5">
						<p class="text-[0.8125rem] font-bold text-white">
							{locale === 'id' ? 'Tentang Nusalaju' : 'About Nusalaju'}
						</p>
						<ul class="space-y-2 text-[0.8125rem] text-slate-300">
							<li><a href="/" class="no-underline hover:text-white hover:underline">{t(locale, 'nav.search')}</a></li>
							<li><a href="/guide" class="no-underline hover:text-white hover:underline">{t(locale, 'nav.guide')}</a></li>
							<li><a href="/support" class="no-underline hover:text-white hover:underline">{t(locale, 'nav.support')}</a></li>
						</ul>
					</div>

					<div class="space-y-2.5">
						<p class="text-[0.8125rem] font-bold text-white">
							{locale === 'id' ? 'Moda Transportasi' : 'Transport Modes'}
						</p>
						<ul class="space-y-2 text-[0.8125rem] text-slate-300">
							<li><a href="/search?mode=bus" class="no-underline hover:text-white hover:underline">{t(locale, 'mode.bus')}</a></li>
							<li><a href="/search?mode=shuttle" class="no-underline hover:text-white hover:underline">{t(locale, 'mode.shuttle')}</a></li>
							<li><a href="/search?mode=train" class="no-underline hover:text-white hover:underline">{t(locale, 'mode.train')}</a></li>
							<li><a href="/search?mode=ferry" class="no-underline hover:text-white hover:underline">{t(locale, 'mode.ferry')}</a></li>
						</ul>
					</div>

					<div class="space-y-2.5">
						<p class="text-[0.8125rem] font-bold text-white">
							{locale === 'id' ? 'Akun & Keamanan' : 'Account & Security'}
						</p>
						<ul class="space-y-2 text-[0.8125rem] text-slate-300">
							{#if user?.role === 'super_admin'}
								<li><a href="/super-admin" class="no-underline hover:text-white hover:underline">{t(locale, 'nav.superAdmin')}</a></li>
								<li><a href="/account" class="no-underline hover:text-white hover:underline">{t(locale, 'nav.account')}</a></li>
							{:else if user?.role === 'customer'}
								<li><a href="/bookings" class="no-underline hover:text-white hover:underline">{t(locale, 'nav.bookings')}</a></li>
								<li><a href="/account" class="no-underline hover:text-white hover:underline">{t(locale, 'nav.account')}</a></li>
							{:else if user?.role === 'staff'}
								<li><a href="/staff" class="no-underline hover:text-white hover:underline">{t(locale, 'nav.staff')}</a></li>
								<li><a href="/account" class="no-underline hover:text-white hover:underline">{t(locale, 'nav.account')}</a></li>
							{:else if user?.role === 'admin'}
								<li><a href="/admin" class="no-underline hover:text-white hover:underline">{t(locale, 'nav.admin')}</a></li>
								<li><a href="/staff" class="no-underline hover:text-white hover:underline">{t(locale, 'nav.staff')}</a></li>
							{:else}
								<li><a href="/login" class="no-underline hover:text-white hover:underline">{t(locale, 'nav.login')}</a></li>
								<li><a href="/register" class="no-underline hover:text-white hover:underline">{t(locale, 'nav.register')}</a></li>
							{/if}
						</ul>
						<p class="pt-1 text-[0.75rem] leading-relaxed text-slate-300">
							{locale === 'id'
								? 'Reservasi kursi real-time, e-ticket QR terverifikasi, dan sesi terenkripsi.'
								: 'Real-time seat locking, verified QR e-tickets, and encrypted sessions.'}
						</p>
					</div>
				</div>

				<div class="mt-8 flex flex-col items-center justify-between gap-2 border-t border-white/10 pt-5 text-[0.75rem] text-slate-300 sm:flex-row">
					<p>© 2026 Nusalaju · {locale === 'id' ? 'Sistem Reservasi Transportasi' : 'Transport Reservation System'}</p>
					<p class="tabular-nums">GNU AGPL-3.0-or-later · v1.0.18</p>
				</div>
			</div>
		</footer>

		<div
			class="no-print fixed right-0 bottom-0 left-0 z-30 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl md:hidden"
		>
			<Tabbar labels={true} icons={true} class="border-t border-black/10 bg-transparent">
				{#each mobileTabItems as item (item.href)}
					<TabbarLink
						active={isMobileTabActive(item.href)}
						href={item.href}
						aria-current={isMobileTabActive(item.href) ? 'page' : undefined}
						class="min-h-[48px]"
					>
						{#snippet icon()}
							{#if item.icon === 'search'}
								<Search class="h-5 w-5" aria-hidden="true" />
							{:else if item.icon === 'guide'}
								<BookOpen class="h-5 w-5" aria-hidden="true" />
							{:else if item.icon === 'support'}
								<Headphones class="h-5 w-5" aria-hidden="true" />
							{:else if item.icon === 'bookings'}
								<Ticket class="h-5 w-5" aria-hidden="true" />
							{:else if item.icon === 'account'}
								<User class="h-5 w-5" aria-hidden="true" />
							{:else if item.icon === 'staff'}
								<LayoutDashboard class="h-5 w-5" aria-hidden="true" />
							{:else if item.icon === 'verifications'}
								<ClipboardCheck class="h-5 w-5" aria-hidden="true" />
							{:else if item.icon === 'checkin'}
								<QrCode class="h-5 w-5" aria-hidden="true" />
							{:else if item.icon === 'sa_system'}
								<Gauge class="h-5 w-5" aria-hidden="true" />
							{:else if item.icon === 'sa_db'}
								<Database class="h-5 w-5" aria-hidden="true" />
							{:else if item.icon === 'sa_traffic'}
								<Activity class="h-5 w-5" aria-hidden="true" />
							{:else if item.icon === 'sa_shell'}
								<Terminal class="h-5 w-5" aria-hidden="true" />
							{:else}
								<ShieldCheck class="h-5 w-5" aria-hidden="true" />
							{/if}
						{/snippet}
						{#snippet label()}
							{t(locale, item.labelKey)}
						{/snippet}
					</TabbarLink>
				{/each}
			</Tabbar>
		</div>
	</div>
</App>

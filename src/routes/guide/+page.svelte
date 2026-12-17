<!-- Copyright (C) 2026 Transport Reservation Contributors -->
<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->

<script lang="ts">
	import {
		ArrowRight,
		Armchair,
		Building2,
		CheckCircle2,
		KeyRound,
		QrCode,
		Search,
		ShieldCheck,
		Store,
		Ticket,
		UserCheck
	} from '@lucide/svelte';
	import type { PageData } from './$types';
	import { t } from '#lib/i18n/index.ts';
	import StatusBadge from '#lib/components/ui/StatusBadge.svelte';

	interface Props {
		data: PageData;
	}

	let { data }: Props = $props();

	const ruleParams = $derived({
		maxSeats: data.rules.maxSeatsPerBooking,
		holdMinutes: data.rules.holdMinutesBankTransfer,
		closeMinutes: data.rules.onlineSalesCloseMinutes,
		cutoffHours: data.rules.cancellationCutoffHours,
		refundPercent: data.rules.refundPercent
	});

	const quickLinks = [
		{ href: '#rules', labelKey: 'guide.jumpRules' },
		{ href: '#steps', labelKey: 'guide.jumpSteps' },
		{ href: '#seat-legend', labelKey: 'guide.jumpSeats' },
		{ href: '#status', labelKey: 'guide.jumpStatus' },
		{ href: '#counter', labelKey: 'guide.jumpCounter' },
		{ href: '#faq', labelKey: 'guide.jumpFaq' }
	] as const;

	const steps = [
		{ num: 1, icon: 'search', titleKey: 'guide.step1Title', bodyKey: 'guide.step1Body', tipKey: 'guide.step1Tip' },
		{ num: 2, icon: 'seat', titleKey: 'guide.step2Title', bodyKey: 'guide.step2Body', tipKey: 'guide.step2Tip' },
		{ num: 3, icon: 'passenger', titleKey: 'guide.step3Title', bodyKey: 'guide.step3Body', tipKey: 'guide.step3Tip' },
		{ num: 4, icon: 'payment', titleKey: 'guide.step4Title', bodyKey: 'guide.step4Body', tipKey: 'guide.step4Tip' },
		{ num: 5, icon: 'verify', titleKey: 'guide.step5Title', bodyKey: 'guide.step5Body', tipKey: 'guide.step5Tip' },
		{ num: 6, icon: 'checkin', titleKey: 'guide.step6Title', bodyKey: 'guide.step6Body', tipKey: 'guide.step6Tip' }
	] as const;

	const seatLegends = [
		{ swatch: 'border border-black/25 bg-white', descKey: 'guide.seatLegendAvailable' },
		{ swatch: 'bg-brand-primary', descKey: 'guide.seatLegendSelected' },
		{ swatch: 'border border-amber-300 bg-amber-100', descKey: 'guide.seatLegendHeld' },
		{ swatch: 'border border-slate-300 bg-slate-200', descKey: 'guide.seatLegendBooked' },
		{ swatch: 'border border-dashed border-slate-400 bg-slate-100', descKey: 'guide.seatLegendDisabled' }
	] as const;

	const statuses = [
		{ status: 'pending_payment', descKey: 'guide.statusPendingDesc' },
		{ status: 'awaiting_verification', descKey: 'guide.statusVerifyingDesc' },
		{ status: 'confirmed', descKey: 'guide.statusConfirmedDesc' },
		{ status: 'cancelled', descKey: 'guide.statusCancelledDesc' },
		{ status: 'expired', descKey: 'guide.statusExpiredDesc' }
	] as const;

	const faqs = [
		{ qKey: 'guide.faq1Q', aKey: 'guide.faq1A' },
		{ qKey: 'guide.faq2Q', aKey: 'guide.faq2A' },
		{ qKey: 'guide.faq3Q', aKey: 'guide.faq3A' },
		{ qKey: 'guide.faq4Q', aKey: 'guide.faq4A' },
		{ qKey: 'guide.faq5Q', aKey: 'guide.faq5A' },
		{ qKey: 'guide.faq6Q', aKey: 'guide.faq6A' },
		{ qKey: 'guide.faq7Q', aKey: 'guide.faq7A' }
	] as const;
</script>

<svelte:head>
	<title>{t(data.locale, 'guide.title')} — {t(data.locale, 'app.name')}</title>
</svelte:head>

<div class="mx-auto max-w-4xl space-y-6 py-2">
	<!-- Intro, Primary Actions & Quick Jump Navigation -->
	<section class="rounded-2xl border border-black/10 bg-white p-6">
		<h1 class="text-[1.5rem] font-semibold tracking-tight text-[#111827]">
			{t(data.locale, 'guide.title')}
		</h1>
		<p class="mt-1.5 text-[0.9375rem] leading-relaxed text-[#52525B]">
			{t(data.locale, 'guide.subtitle')}
		</p>
		<div class="mt-5 flex flex-wrap gap-3">
			<a
				href="/"
				class="interactive-transition inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-brand-primary px-5 text-[0.9375rem] font-semibold text-white no-underline hover:opacity-95"
			>
				<span>{t(data.locale, 'guide.ctaSearch')}</span>
				<ArrowRight class="h-4 w-4" aria-hidden="true" />
			</a>
			<a
				href={data.user ? '/bookings' : '/login'}
				class="interactive-transition inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-black/15 bg-white px-5 text-[0.9375rem] font-semibold text-[#111827] no-underline hover:bg-black/5"
			>
				<Ticket class="h-4 w-4 text-brand-primary" aria-hidden="true" />
				<span>{data.user ? t(data.locale, 'guide.ctaBookings') : t(data.locale, 'nav.login')}</span>
			</a>
		</div>

		<nav
			aria-label={t(data.locale, 'guide.quickJumpLabel')}
			class="mt-5 flex flex-wrap gap-2 border-t border-black/8 pt-4"
		>
			{#each quickLinks as ql (ql.href)}
				<a
					href={ql.href}
					class="interactive-transition inline-flex min-h-[36px] items-center rounded-xl bg-[#F2F2F7] px-3 text-[0.8125rem] font-semibold text-[#111827] no-underline hover:bg-brand-primary/10 hover:text-brand-primary"
				>
					{t(data.locale, ql.labelKey)}
				</a>
			{/each}
		</nav>
	</section>

	<!-- Live Operator Rules Summary -->
	<section id="rules" aria-labelledby="guide-rules-heading" class="rounded-2xl border border-black/10 bg-white p-6">
		<div class="mb-4 flex items-center gap-2">
			<ShieldCheck class="h-5 w-5 text-brand-primary" aria-hidden="true" />
			<h2 id="guide-rules-heading" class="text-[1.125rem] font-semibold tracking-tight text-[#111827]">
				{t(data.locale, 'guide.rulesHeading')}
			</h2>
		</div>
		<p class="mb-4 text-[0.875rem] text-[#52525B]">
			{t(data.locale, 'guide.rulesSubtitle')}
		</p>
		<div class="grid grid-cols-2 gap-3 md:grid-cols-4">
			<div class="rounded-xl bg-[#F2F2F7] p-3.5">
				<div class="text-[0.75rem] font-medium text-[#52525B]">
					{t(data.locale, 'guide.ruleMaxSeatsLabel')}
				</div>
				<div class="tabular-nums mt-1 text-[1.125rem] font-bold text-[#111827]">
					{t(data.locale, 'guide.ruleMaxSeatsVal', { count: data.rules.maxSeatsPerBooking })}
				</div>
			</div>
			<div class="rounded-xl bg-[#F2F2F7] p-3.5">
				<div class="text-[0.75rem] font-medium text-[#52525B]">
					{t(data.locale, 'guide.ruleHoldLabel')}
				</div>
				<div class="tabular-nums mt-1 text-[1.125rem] font-bold text-[#111827]">
					{t(data.locale, 'guide.ruleHoldVal', { minutes: data.rules.holdMinutesBankTransfer })}
				</div>
			</div>
			<div class="rounded-xl bg-[#F2F2F7] p-3.5">
				<div class="text-[0.75rem] font-medium text-[#52525B]">
					{t(data.locale, 'guide.ruleCancelLabel')}
				</div>
				<div class="tabular-nums mt-1 text-[1.125rem] font-bold text-[#111827]">
					{t(data.locale, 'guide.ruleCancelVal', { hours: data.rules.cancellationCutoffHours })}
				</div>
			</div>
			<div class="rounded-xl bg-[#F2F2F7] p-3.5">
				<div class="text-[0.75rem] font-medium text-[#52525B]">
					{t(data.locale, 'guide.ruleRefundLabel')}
				</div>
				<div class="tabular-nums mt-1 text-[1.125rem] font-bold text-[#111827]">
					{t(data.locale, 'guide.ruleRefundVal', { percent: data.rules.refundPercent })}
				</div>
			</div>
		</div>
		<p class="mt-3.5 text-[0.8125rem] leading-relaxed text-[#52525B]">
			{t(data.locale, 'guide.groupBookingNote', ruleParams)}
		</p>
	</section>

	<!-- 6 Complete Steps -->
	<section id="steps" aria-labelledby="guide-steps-heading" class="space-y-3">
		<h2 id="guide-steps-heading" class="text-[1.125rem] font-semibold tracking-tight text-[#111827]">
			{t(data.locale, 'guide.stepsHeading')}
		</h2>

		<ol class="space-y-3">
			{#each steps as step (step.num)}
				<li class="rounded-2xl border border-black/10 bg-white p-5">
					<div class="flex items-start gap-4">
						<div class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-primary/10 text-brand-primary">
							{#if step.icon === 'search'}
								<Search class="h-5 w-5" aria-hidden="true" />
							{:else if step.icon === 'seat'}
								<Armchair class="h-5 w-5" aria-hidden="true" />
							{:else if step.icon === 'passenger'}
								<UserCheck class="h-5 w-5" aria-hidden="true" />
							{:else if step.icon === 'payment'}
								<Building2 class="h-5 w-5" aria-hidden="true" />
							{:else if step.icon === 'verify'}
								<CheckCircle2 class="h-5 w-5" aria-hidden="true" />
							{:else}
								<QrCode class="h-5 w-5" aria-hidden="true" />
							{/if}
						</div>

						<div class="min-w-0 flex-1 space-y-2">
							<h3 class="text-[1rem] font-semibold text-[#111827]">
								<span class="tabular-nums mr-1.5 text-brand-primary">{step.num}.</span>
								{t(data.locale, step.titleKey)}
							</h3>
							<p class="text-[0.9375rem] leading-relaxed text-[#374151]">
								{t(data.locale, step.bodyKey, ruleParams)}
							</p>
							<p class="rounded-xl bg-[#F2F2F7] px-3.5 py-2 text-[0.8125rem] text-[#52525B]">
								{t(data.locale, step.tipKey, ruleParams)}
							</p>
						</div>
					</div>
				</li>
			{/each}
		</ol>
	</section>

	<!-- Seat Map Color Legend -->
	<section id="seat-legend" aria-labelledby="guide-seat-legend-heading" class="rounded-2xl border border-black/10 bg-white p-6 space-y-4">
		<div>
			<h2 id="guide-seat-legend-heading" class="text-[1.125rem] font-semibold tracking-tight text-[#111827]">
				{t(data.locale, 'guide.seatLegendHeading')}
			</h2>
			<p class="mt-1 text-[0.875rem] text-[#52525B]">
				{t(data.locale, 'guide.seatLegendSubtitle')}
			</p>
		</div>
		<ul class="space-y-2.5">
			{#each seatLegends as item (item.descKey)}
				<li class="flex items-start gap-3 text-[0.875rem] text-[#374151]">
					<span class="mt-0.5 h-5 w-5 shrink-0 rounded-md {item.swatch}" aria-hidden="true"></span>
					<span>{t(data.locale, item.descKey)}</span>
				</li>
			{/each}
		</ul>
	</section>

	<!-- Booking Status Meanings -->
	<section id="status" aria-labelledby="guide-status-heading" class="rounded-2xl border border-black/10 bg-white p-6 space-y-4">
		<div>
			<h2 id="guide-status-heading" class="text-[1.125rem] font-semibold tracking-tight text-[#111827]">
				{t(data.locale, 'guide.statusHeading')}
			</h2>
			<p class="mt-1 text-[0.875rem] text-[#52525B]">
				{t(data.locale, 'guide.statusSubtitle')}
			</p>
		</div>

		<div class="divide-y divide-black/10">
			{#each statuses as item (item.status)}
				<div class="flex flex-col gap-2 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:gap-4">
					<div class="w-44 shrink-0">
						<StatusBadge status={item.status} locale={data.locale} />
					</div>
					<p class="text-[0.875rem] leading-relaxed text-[#374151]">
						{t(data.locale, item.descKey)}
					</p>
				</div>
			{/each}
		</div>
	</section>

	<!-- Counter Cash Sales, Boarding Check-in & Account Security -->
	<div id="counter" class="grid grid-cols-1 gap-4 md:grid-cols-2">
		<section aria-labelledby="guide-counter-heading" class="rounded-2xl border border-black/10 bg-white p-6">
			<div class="flex items-start gap-3">
				<Store class="mt-0.5 h-5 w-5 shrink-0 text-brand-primary" aria-hidden="true" />
				<div>
					<h2 id="guide-counter-heading" class="text-[1.0625rem] font-semibold tracking-tight text-[#111827]">
						{t(data.locale, 'guide.counterHeading')}
					</h2>
					<p class="mt-1.5 text-[0.875rem] leading-relaxed text-[#374151]">
						{t(data.locale, 'guide.counterBody')}
					</p>
				</div>
			</div>
		</section>

		<section aria-labelledby="guide-account-heading" class="rounded-2xl border border-black/10 bg-white p-6">
			<div class="flex items-start gap-3">
				<KeyRound class="mt-0.5 h-5 w-5 shrink-0 text-brand-primary" aria-hidden="true" />
				<div>
					<h2 id="guide-account-heading" class="text-[1.0625rem] font-semibold tracking-tight text-[#111827]">
						{t(data.locale, 'guide.accountHeading')}
					</h2>
					<p class="mt-1.5 text-[0.875rem] leading-relaxed text-[#374151]">
						{t(data.locale, 'guide.accountBody')}
					</p>
				</div>
			</div>
		</section>
	</div>

	<!-- FAQ -->
	<section id="faq" aria-labelledby="guide-faq-heading" class="rounded-2xl border border-black/10 bg-white p-6 space-y-3">
		<h2 id="guide-faq-heading" class="text-[1.125rem] font-semibold tracking-tight text-[#111827]">
			{t(data.locale, 'guide.faqHeading')}
		</h2>

		<div class="divide-y divide-black/10">
			{#each faqs as faq (faq.qKey)}
				<details class="group py-3 first:pt-1 last:pb-0">
					<summary class="flex min-h-[44px] cursor-pointer list-none items-center justify-between gap-3 text-[0.9375rem] font-semibold text-[#111827]">
						<span>{t(data.locale, faq.qKey)}</span>
						<span class="text-[#52525B] transition-transform group-open:rotate-45" aria-hidden="true">+</span>
					</summary>
					<p class="mt-2 text-[0.875rem] leading-relaxed text-[#52525B]">
						{t(data.locale, faq.aKey, ruleParams)}
					</p>
				</details>
			{/each}
		</div>
	</section>

	<!-- Demo Accounts Info (ONLY visible in local memory demo mode) -->
	{#if data.isDemoMode}
		<section aria-labelledby="guide-demo-heading" class="rounded-2xl border border-brand-primary/25 bg-white p-6 space-y-3">
			<h2 id="guide-demo-heading" class="text-[1.125rem] font-semibold tracking-tight text-[#111827]">
				{t(data.locale, 'guide.demoHeading')}
			</h2>
			<p class="text-[0.875rem] text-[#52525B]">{t(data.locale, 'guide.demoBody')}</p>
			<div class="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
				<div class="rounded-xl bg-[#F2F2F7] p-3 text-[0.8125rem]">
					<div class="font-semibold text-[#111827]">{t(data.locale, 'guide.demoCustomer')}</div>
					<div class="mt-0.5 text-[#52525B]">customer@demo.test</div>
				</div>
				<div class="rounded-xl bg-[#F2F2F7] p-3 text-[0.8125rem]">
					<div class="font-semibold text-[#111827]">{t(data.locale, 'guide.demoStaff')}</div>
					<div class="mt-0.5 text-[#52525B]">staff@demo.test</div>
				</div>
				<div class="rounded-xl bg-[#F2F2F7] p-3 text-[0.8125rem]">
					<div class="font-semibold text-[#111827]">{t(data.locale, 'guide.demoAdmin')}</div>
					<div class="mt-0.5 text-[#52525B]">admin@demo.test</div>
				</div>
			</div>
		</section>
	{/if}
</div>

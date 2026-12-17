<!-- Copyright (C) 2026 Transport Reservation Contributors -->
<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->

<script lang="ts">
	import { onDestroy, onMount } from 'svelte';
	import { enhance } from '$app/forms';
	import {
		AlertCircle,
		ArrowRight,
		CalendarClock,
		CheckCircle2,
		ChevronDown,
		Clock,
		CreditCard,
		Headphones,
		HelpCircle,
		LogIn,
		MessageSquarePlus,
		MessageSquareText,
		QrCode,
		RotateCcw,
		Search,
		ShieldCheck,
		UserCog,
		X
	} from '@lucide/svelte';
	import type { PageData, ActionData } from './$types';
	import type { SupportCategory } from '#lib/domain/support.ts';
	import { buildSupportFaqItems, filterSupportFaqItems } from '#lib/domain/support-faq.ts';
	import {
		formatCountdownMmSs,
		getQueueDeadline,
		getResolveDeadline
	} from '#lib/domain/support-lifecycle.ts';
	import { formatZonedDateTime } from '#lib/domain/time.ts';
	import { t } from '#lib/i18n/index.ts';
	import CopyCodeButton from '#lib/components/ui/CopyCodeButton.svelte';
	import Pagination from '#lib/components/ui/Pagination.svelte';
	import SupportStatusBadge from '#lib/components/ui/SupportStatusBadge.svelte';

	interface Props {
		data: PageData;
		form: ActionData;
	}

	let { data, form }: Props = $props();

	let searchQuery = $state('');
	let activeCategoryFilter = $state<SupportCategory | ''>('');
	let category = $state<SupportCategory>('other');
	let bookingCode = $state('');
	let priority = $state<'normal' | 'urgent'>('normal');
	let subject = $state('');
	let message = $state('');
	let submitting = $state(false);
	let nowMs = $state(Date.now());
	let tickTimer: ReturnType<typeof setInterval> | null = null;

	onMount(() => {
		tickTimer = setInterval(() => {
			nowMs = Date.now();
		}, 1000);
	});

	onDestroy(() => {
		if (tickTimer) clearInterval(tickTimer);
	});

	$effect(() => {
		if (!bookingCode && data.prefillBooking) {
			bookingCode = data.prefillBooking;
		}
		if (data.prefillCategory && category === 'other') {
			category = data.prefillCategory;
		}
	});

	const categories: SupportCategory[] = [
		'payment',
		'refund',
		'schedule',
		'checkin',
		'account',
		'other'
	];

	const categoryTiles = [
		{ id: 'payment' as const, icon: CreditCard, tint: 'bg-[#EFF6FF] text-[#0066CC]' },
		{ id: 'refund' as const, icon: RotateCcw, tint: 'bg-[#FFF7ED] text-[#C2410C]' },
		{ id: 'schedule' as const, icon: CalendarClock, tint: 'bg-emerald-50 text-emerald-700' },
		{ id: 'checkin' as const, icon: QrCode, tint: 'bg-sky-50 text-sky-700' },
		{ id: 'account' as const, icon: UserCog, tint: 'bg-slate-100 text-slate-700' },
		{ id: 'other' as const, icon: HelpCircle, tint: 'bg-amber-50 text-amber-800' }
	];

	const allFaqs = $derived(
		buildSupportFaqItems(data.locale, {
			holdMinutes: data.settings.hold_minutes_bank_transfer,
			cutoffHours: data.settings.cancellation_cutoff_hours,
			refundPercent: data.settings.refund_percent,
			maxSeats: data.settings.max_seats_per_booking,
			bankName: data.settings.bank_name || 'Bank Operator'
		})
	);

	const filteredFaqs = $derived(filterSupportFaqItems(allFaqs, searchQuery, activeCategoryFilter));

	const activeCountdownNotice = $derived.by(() => {
		const active = data.activeTicket;
		if (!active) return '';
		if (active.status === 'open' && !active.assignedStaffId) {
			const deadline = getQueueDeadline(active, data.automationConfig.queueTimeoutMinutes);
			if (!deadline) return '';
			return t(data.locale, 'support.queueCountdownNotice', {
				countdown: formatCountdownMmSs(deadline.getTime() - nowMs)
			});
		}
		if (active.status === 'resolved' && active.resolvedAt) {
			const deadline = getResolveDeadline(active, data.automationConfig.resolveTimeoutMinutes);
			if (!deadline) return '';
			return t(data.locale, 'support.resolveCountdownNotice', {
				countdown: formatCountdownMmSs(deadline.getTime() - nowMs)
			});
		}
		return '';
	});

	function selectCategoryTile(cat: SupportCategory) {
		activeCategoryFilter = activeCategoryFilter === cat ? '' : cat;
		category = cat;
	}

	function startTicketForTopic(cat: SupportCategory, suggestedSubject: string) {
		category = cat;
		if (!subject.trim()) {
			subject = suggestedSubject;
		}
		const target = document.getElementById('create-ticket');
		target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
	}
</script>

<svelte:head>
	<title>{t(data.locale, 'support.pageTitle')} — {t(data.locale, 'app.name')}</title>
</svelte:head>

<div class="space-y-6">
	<!-- Traveloka-Style Help Center Hero with Centered Instant Search -->
	<section class="overflow-hidden rounded-3xl bg-gradient-to-r from-[#0B1F3A] via-[#004C99] to-[#0066CC] px-5 py-7 text-white sm:px-8 sm:py-9">
		<div class="mx-auto max-w-2xl text-center space-y-4">
			<div class="space-y-1.5">
				<h1 class="text-[1.625rem] font-bold leading-tight tracking-tight sm:text-[2rem]">
					{t(data.locale, 'support.heroTitle')}
				</h1>
				<p class="text-[0.9375rem] leading-relaxed text-white/90">
					{t(data.locale, 'support.heroSubtitle', { operator: data.settings.operator_name })}
				</p>
			</div>

			<div class="relative mx-auto max-w-xl">
				<Search
					class="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-[#52525B]"
					aria-hidden="true"
				/>
				<input
					type="search"
					bind:value={searchQuery}
					aria-label={t(data.locale, 'support.searchPlaceholder')}
					placeholder={t(data.locale, 'support.searchPlaceholder')}
					class="min-h-[46px] w-full rounded-2xl border border-white/20 bg-white pr-10 pl-11 text-sm text-[#111827] shadow-sm placeholder:text-[#52525B]"
				/>
				{#if searchQuery}
					<button
						type="button"
						onclick={() => (searchQuery = '')}
						aria-label={t(data.locale, 'support.clearSearch')}
						class="absolute top-1/2 right-2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-[#52525B] hover:bg-slate-100 hover:text-[#111827]"
					>
						<X class="h-4 w-4" aria-hidden="true" />
					</button>
				{/if}
			</div>
		</div>
	</section>

	<!-- Traveloka 2-Column Help Center: Left Inline Popular FAQ + Right 6-Category Interactive Grid -->
	<section class="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
		<!-- Left: Inline Expandable Answers (Zero bouncing to /guide#) -->
		<div class="rounded-2xl border border-black/10 bg-white p-5 sm:p-6 space-y-4 lg:col-span-7">
			<div class="flex flex-wrap items-center justify-between gap-2 border-b border-black/8 pb-3">
				<div>
					<h2 class="text-base font-bold text-[#111827]">{t(data.locale, 'support.popularTopicsTitle')}</h2>
					<p class="text-xs text-[#52525B]">{t(data.locale, 'support.inlineAnswerHint')}</p>
				</div>
				{#if activeCategoryFilter || searchQuery}
					<button
						type="button"
						onclick={() => {
							activeCategoryFilter = '';
							searchQuery = '';
						}}
						class="text-xs font-semibold text-[#0066CC] hover:underline"
					>
						{t(data.locale, 'support.showAllTopics')}
					</button>
				{/if}
			</div>

			{#if filteredFaqs.length === 0}
				<div class="rounded-xl border border-dashed border-slate-200 bg-[#F8FAFC] p-5 text-center space-y-2">
					<p class="text-sm font-semibold text-[#111827]">{t(data.locale, 'support.noFaqMatch')}</p>
					<p class="text-xs text-[#52525B]">{t(data.locale, 'support.noFaqMatchSub')}</p>
				</div>
			{:else}
				<div class="divide-y divide-slate-100">
					{#each filteredFaqs as item (item.id)}
						<details class="group py-3 first:pt-0 last:pb-0">
							<summary class="flex cursor-pointer list-none items-center justify-between gap-3 py-1 text-sm font-semibold text-[#111827] hover:text-[#0066CC]">
								<span>{item.question}</span>
								<ChevronDown
									class="h-4 w-4 shrink-0 text-[#52525B] transition-transform duration-150 group-open:rotate-180"
									aria-hidden="true"
								/>
							</summary>
							<div class="mt-2.5 space-y-3 rounded-xl bg-[#F8FAFC] p-3.5 text-[0.8125rem] leading-relaxed text-[#374151]">
								<p>{item.answer}</p>
								{#if data.user}
									<button
										type="button"
										onclick={() => startTicketForTopic(item.category, item.suggestedSubject)}
										class="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0066CC] hover:underline"
									>
										<span>{t(data.locale, 'support.createTicketForTopic')}</span>
										<ArrowRight class="h-3.5 w-3.5" aria-hidden="true" />
									</button>
								{/if}
							</div>
						</details>
					{/each}
				</div>
			{/if}
		</div>

		<!-- Right: Browse by Issue Category (6 Interactive Tiles) -->
		<div class="rounded-2xl border border-black/10 bg-white p-5 sm:p-6 space-y-4 lg:col-span-5">
			<div class="border-b border-black/8 pb-3">
				<h2 class="text-base font-bold text-[#111827]">{t(data.locale, 'support.browseByCategory')}</h2>
				<p class="text-xs text-[#52525B]">{t(data.locale, 'support.browseByCategorySub')}</p>
			</div>

			<div class="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-2">
				{#each categoryTiles as tile (tile.id)}
					{@const Icon = tile.icon}
					{@const isSelected = activeCategoryFilter === tile.id}
					<button
						type="button"
						onclick={() => selectCategoryTile(tile.id)}
						aria-pressed={isSelected}
						class="interactive-transition flex flex-col items-start gap-2 rounded-xl border p-3.5 text-left {isSelected
							? 'border-[#0066CC] bg-[#EFF6FF]'
							: 'border-slate-200 bg-white hover:border-[#0066CC]/50 hover:bg-[#F8FAFC]'}"
					>
						<span class="flex h-9 w-9 items-center justify-center rounded-xl {tile.tint}">
							<Icon class="h-4.5 w-4.5" aria-hidden="true" />
						</span>
						<span class="text-xs font-semibold text-[#111827]">
							{t(data.locale, `support.category.${tile.id}`)}
						</span>
					</button>
				{/each}
			</div>

			<div class="flex items-start gap-2.5 rounded-xl bg-[#F8FAFC] p-3.5 text-xs leading-relaxed text-[#52525B]">
				<ShieldCheck class="mt-0.5 h-4 w-4 shrink-0 text-[#0066CC]" aria-hidden="true" />
				<p>{t(data.locale, 'support.safetyNotice', { operator: data.settings.operator_name })}</p>
			</div>
		</div>
	</section>

	<!-- Customer Ticket Desk: Login Prompt for Guests OR Active Session Guard / Ticket Creation + Live Ticket List -->
	{#if !data.user}
		<section class="rounded-2xl border border-[#0066CC]/20 bg-[#F2F6FC] p-6 text-center space-y-3">
			<div class="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#0066CC]/10 text-[#0066CC]">
				<LogIn class="h-6 w-6" aria-hidden="true" />
			</div>
			<h2 class="text-lg font-bold text-[#111827]">{t(data.locale, 'support.guestTitle')}</h2>
			<p class="mx-auto max-w-lg text-sm text-[#52525B]">
				{t(data.locale, 'support.guestSubtitle')}
			</p>
			<div class="flex flex-wrap items-center justify-center gap-3 pt-1">
				<a
					href="/login?redirectTo=%2Fsupport"
					class="interactive-transition inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[#0066CC] px-5 text-sm font-semibold text-white no-underline hover:bg-[#0052A3]"
				>
					{t(data.locale, 'nav.login')}
				</a>
				<a
					href="/register"
					class="interactive-transition inline-flex min-h-[44px] items-center justify-center rounded-xl border border-slate-300 bg-white px-5 text-sm font-semibold text-slate-900 no-underline hover:border-[#0066CC] hover:bg-[#EFF6FF] hover:text-[#004C99]"
				>
					{t(data.locale, 'nav.register')}
				</a>
			</div>
		</section>
	{:else}
		<div class="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
			<!-- Active Session Guard OR Create New Support Ticket -->
			<section
				id="create-ticket"
				class="rounded-2xl border border-black/10 bg-white p-5 sm:p-6 space-y-4 lg:col-span-5"
			>
				{#if data.activeTicket}
					<div class="flex items-start gap-3 border-b border-black/8 pb-3">
						<div class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#0066CC]">
							<Headphones class="h-5 w-5" aria-hidden="true" />
						</div>
						<div class="space-y-0.5">
							<h2 class="text-base font-bold text-[#111827]">
								{t(data.locale, 'support.activeSessionGuardTitle')}
							</h2>
							<p class="text-xs leading-relaxed text-[#52525B]">
								{t(data.locale, 'support.activeSessionGuardBody')}
							</p>
						</div>
					</div>

					<div class="rounded-xl border border-[#0066CC]/25 bg-[#F8FAFC] p-4 space-y-2.5">
						<div class="flex flex-wrap items-center gap-2">
							<CopyCodeButton
								code={data.activeTicket.ticketCode}
								locale={data.locale}
								label="kode tiket CS"
								size="xs"
							/>
							<SupportStatusBadge status={data.activeTicket.status} locale={data.locale} />
						</div>
						<p class="text-sm font-bold text-[#111827]">{data.activeTicket.subject}</p>
						{#if data.activeTicket.assignedStaffName}
							<p class="text-xs font-medium text-[#004C99]">
								{t(data.locale, 'support.handledByAgent', { agent: data.activeTicket.assignedStaffName })}
							</p>
						{/if}
						{#if activeCountdownNotice}
							<p class="flex items-start gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-2 text-[11px] font-medium text-amber-900 tabular-nums">
								<Clock class="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700" aria-hidden="true" />
								<span>{activeCountdownNotice}</span>
							</p>
						{/if}
					</div>

					<a
						href={`/support/${data.activeTicket.ticketCode}`}
						class="interactive-transition inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#0066CC] px-5 text-sm font-semibold text-white no-underline hover:bg-[#0052A3]"
					>
						<span>{t(data.locale, 'support.resumeActiveSessionButton')}</span>
						<ArrowRight class="h-4 w-4" aria-hidden="true" />
					</a>
				{:else}
					<div class="flex items-center gap-2.5 border-b border-black/8 pb-3">
						<div class="flex h-9 w-9 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#0066CC]">
							<MessageSquarePlus class="h-5 w-5" aria-hidden="true" />
						</div>
						<div>
							<h2 class="text-base font-bold text-[#111827]">{t(data.locale, 'support.newTicketTitle')}</h2>
							<p class="text-xs text-[#52525B]">{t(data.locale, 'support.newTicketSubtitle')}</p>
						</div>
					</div>

					{#if form?.errorCode}
						<div
							role="alert"
							class="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800"
						>
							<AlertCircle class="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
							<span>{t(data.locale, `error.${form.errorCode}`)}</span>
						</div>
					{/if}

					<form
						method="POST"
						action="?/create"
						use:enhance={() => {
							submitting = true;
							return async ({ update }) => {
								submitting = false;
								await update();
							};
						}}
						class="space-y-3.5"
					>
						<div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
							<label class="block">
								<span class="mb-1 block text-xs font-semibold text-slate-700">
									{t(data.locale, 'support.fieldCategory')}
								</span>
								<select
									name="category"
									bind:value={category}
									class="min-h-[42px] w-full rounded-xl border border-slate-300 bg-[#F8FAFC] px-3 text-sm text-slate-900 focus:border-[#0066CC] focus:bg-white"
								>
									{#each categories as cat (cat)}
										<option value={cat}>{t(data.locale, `support.category.${cat}`)}</option>
									{/each}
								</select>
							</label>

							<label class="block">
								<span class="mb-1 block text-xs font-semibold text-slate-700">
									{t(data.locale, 'support.fieldPriority')}
								</span>
								<select
									name="priority"
									bind:value={priority}
									class="min-h-[42px] w-full rounded-xl border border-slate-300 bg-[#F8FAFC] px-3 text-sm text-slate-900 focus:border-[#0066CC] focus:bg-white"
								>
									<option value="normal">{t(data.locale, 'support.priority.normal')}</option>
									<option value="urgent">{t(data.locale, 'support.priority.urgent')}</option>
								</select>
							</label>
						</div>

						<label class="block">
							<span class="mb-1 flex items-baseline justify-between gap-2 text-xs font-semibold text-slate-700">
								<span>{t(data.locale, 'support.fieldBookingCode')}</span>
								<span class="font-normal text-[#52525B]">{t(data.locale, 'common.optional')}</span>
							</span>
							{#if data.recentBookings.length > 0}
								<div class="mb-1.5 flex flex-wrap gap-1.5">
									{#each data.recentBookings.slice(0, 4) as rb (rb.bookingCode)}
										<button
											type="button"
											onclick={() => (bookingCode = rb.bookingCode)}
											class="rounded-lg border px-2 py-0.5 font-mono text-[11px] font-semibold transition-colors {bookingCode ===
											rb.bookingCode
												? 'border-[#0066CC] bg-[#0066CC] text-white'
												: 'border-slate-200 bg-slate-50 text-slate-800 hover:border-[#0066CC] hover:bg-[#EFF6FF] hover:text-[#004C99]'}"
										>
											{rb.bookingCode}
										</button>
									{/each}
								</div>
							{/if}
							<input
								type="text"
								name="bookingCode"
								bind:value={bookingCode}
								oninput={() => (bookingCode = bookingCode.trimStart().toUpperCase())}
								maxlength="16"
								placeholder={t(data.locale, 'support.fieldBookingPlaceholder')}
								class="min-h-[42px] w-full rounded-xl border border-slate-300 bg-[#F8FAFC] px-3 font-mono text-sm uppercase text-slate-900 focus:border-[#0066CC] focus:bg-white"
							/>
						</label>

						<label class="block">
							<span class="mb-1 block text-xs font-semibold text-slate-700">
								{t(data.locale, 'support.fieldSubject')}
							</span>
							<input
								type="text"
								name="subject"
								required
								minlength="5"
								maxlength="160"
								bind:value={subject}
								placeholder={t(data.locale, 'support.fieldSubjectPlaceholder')}
								class="min-h-[42px] w-full rounded-xl border border-slate-300 bg-[#F8FAFC] px-3 text-sm text-slate-900 focus:border-[#0066CC] focus:bg-white"
							/>
						</label>

						<label class="block">
							<span class="mb-1 block text-xs font-semibold text-slate-700">
								{t(data.locale, 'support.fieldMessage')}
							</span>
							<textarea
								name="message"
								required
								minlength="5"
								maxlength="2000"
								rows="4"
								bind:value={message}
								placeholder={t(data.locale, 'support.fieldMessagePlaceholder')}
								class="w-full rounded-xl border border-slate-300 bg-[#F8FAFC] px-3 py-2.5 text-sm text-slate-900 focus:border-[#0066CC] focus:bg-white"
							></textarea>
						</label>

						<button
							type="submit"
							disabled={submitting}
							class="interactive-transition inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#0066CC] px-5 text-sm font-semibold text-white hover:bg-[#0052A3] disabled:opacity-55"
						>
							<Headphones class="h-4 w-4" aria-hidden="true" />
							<span>{submitting ? t(data.locale, 'common.loading') : t(data.locale, 'support.submitTicket')}</span>
						</button>
					</form>
				{/if}
			</section>

			<!-- Customer's Ticket List -->
			<section class="rounded-2xl border border-black/10 bg-white p-5 sm:p-6 space-y-4 lg:col-span-7">
				<div class="flex flex-wrap items-center justify-between gap-2 border-b border-black/8 pb-3">
					<div class="flex items-center gap-2">
						<MessageSquareText class="h-5 w-5 text-[#0066CC]" aria-hidden="true" />
						<h2 class="text-base font-bold text-[#111827]">{t(data.locale, 'support.myTicketsTitle')}</h2>
					</div>
					{#if data.user.role === 'staff' || data.user.role === 'admin'}
						<a
							href="/staff/support"
							class="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-[#EFF6FF] px-3 text-xs font-semibold text-[#004C99] no-underline hover:bg-[#DBEAFE]"
						>
							<span>{t(data.locale, 'support.openStaffInbox')}</span>
							<ArrowRight class="h-3.5 w-3.5" aria-hidden="true" />
						</a>
					{/if}
				</div>

				<div class="no-scrollbar flex flex-nowrap gap-1.5 overflow-x-auto sm:flex-wrap sm:overflow-visible">
					{#each (['', 'open', 'in_progress', 'resolved', 'closed'] as const) as st (st)}
						<a
							href={st ? `/support?status=${st}` : '/support'}
							class="interactive-transition inline-flex min-h-[34px] shrink-0 items-center rounded-full border px-3 text-xs font-semibold no-underline {data.statusFilter ===
							st
								? 'border-[#0066CC] bg-[#0066CC] text-white'
								: 'border-slate-200 bg-white text-slate-700 hover:border-[#0066CC] hover:bg-[#EFF6FF] hover:text-[#004C99]'}"
						>
							{st === '' ? t(data.locale, 'common.all') : t(data.locale, `support.status.${st}`)}
						</a>
					{/each}
				</div>

				{#if !data.tickets || data.tickets.items.length === 0}
					<div class="rounded-2xl border border-dashed border-slate-200 bg-[#F8FAFC] px-4 py-8 text-center space-y-1.5">
						<CheckCircle2 class="mx-auto h-7 w-7 text-slate-500" aria-hidden="true" />
						<p class="text-sm font-semibold text-slate-800">{t(data.locale, 'support.noTicketsTitle')}</p>
						<p class="text-xs text-[#52525B]">{t(data.locale, 'support.noTicketsBody')}</p>
					</div>
				{:else}
					<div class="space-y-3">
						{#each data.tickets.items as ticket (ticket.id)}
							<article class="rounded-xl border border-slate-200 bg-white p-4 transition-colors hover:border-[#0066CC]/45">
								<div class="flex flex-wrap items-start justify-between gap-2">
									<div class="space-y-1">
										<div class="flex flex-wrap items-center gap-2">
											<CopyCodeButton
												code={ticket.ticketCode}
												locale={data.locale}
												label="kode tiket CS"
												size="xs"
											/>
											<SupportStatusBadge status={ticket.status} locale={data.locale} />
											<span class="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
												{t(data.locale, `support.category.${ticket.category}`)}
											</span>
											{#if ticket.bookingCode}
												<span class="font-mono text-[11px] font-semibold text-[#0066CC]">
													#{ticket.bookingCode}
												</span>
											{/if}
										</div>
										<a
											href={`/support/${ticket.ticketCode}`}
											class="block text-sm font-bold text-[#111827] no-underline hover:text-[#0066CC]"
										>
											{ticket.subject}
										</a>
										<p class="line-clamp-2 text-xs text-[#52525B]">{ticket.lastMessagePreview}</p>
									</div>

									<a
										href={`/support/${ticket.ticketCode}`}
										class="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-xl bg-[#EFF6FF] px-3 text-xs font-semibold text-[#004C99] no-underline transition-colors hover:bg-[#DBEAFE]"
									>
										<span>{t(data.locale, 'support.openThread')}</span>
										<ArrowRight class="h-3.5 w-3.5" aria-hidden="true" />
									</a>
								</div>

								<div class="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2 text-[11px] text-[#52525B]">
									<span>{t(data.locale, 'support.messageCount', { count: ticket.messageCount })}</span>
									<span class="tabular-nums">
										{formatZonedDateTime(ticket.updatedAt, data.timeZone, data.locale)}
									</span>
								</div>
							</article>
						{/each}
					</div>

					<Pagination
						page={data.tickets.page}
						totalPages={data.tickets.totalPages}
						basePath="/support"
						query={data.statusFilter ? { status: data.statusFilter } : {}}
						locale={data.locale}
					/>
				{/if}
			</section>
		</div>
	{/if}
</div>

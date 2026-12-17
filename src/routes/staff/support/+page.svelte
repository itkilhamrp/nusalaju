<!-- Copyright (C) 2026 Transport Reservation Contributors -->
<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->

<script lang="ts">
	import {
		Archive,
		ArrowRight,
		ArrowRightLeft,
		CheckCircle2,
		Eye,
		Headphones,
		Search,
		Star,
		UserCheck
	} from '@lucide/svelte';
	import type { PageData } from './$types';
	import { getSupportAssignmentDisplayState } from '#lib/domain/support-lifecycle.ts';
	import { formatZonedDateTime } from '#lib/domain/time.ts';
	import { t } from '#lib/i18n/index.ts';
	import StaffShell from '#lib/components/staff/StaffShell.svelte';
	import CopyCodeButton from '#lib/components/ui/CopyCodeButton.svelte';
	import Pagination from '#lib/components/ui/Pagination.svelte';
	import SupportStatusBadge from '#lib/components/ui/SupportStatusBadge.svelte';

	interface Props {
		data: PageData;
	}

	let { data }: Props = $props();

	const assigneeTabs = $derived([
		{ id: '', label: t(data.locale, 'common.all') },
		{ id: 'unassigned', label: t(data.locale, 'support.filterUnassigned') },
		{ id: 'mine', label: t(data.locale, 'support.filterMine') },
		{ id: 'others', label: t(data.locale, 'support.filterOthers') }
	]);
</script>

<svelte:head>
	<title>{t(data.locale, 'support.staffInboxTitle')} — {t(data.locale, 'app.name')}</title>
</svelte:head>

<StaffShell
	locale={data.locale}
	activePath="/staff/support"
	title={t(data.locale, 'support.staffInboxTitle')}
	subtitle={t(data.locale, 'support.staffInboxSubtitle')}
	userRole={data.user?.role}
	pendingVerifications={data.pendingVerifications}
>
	<!-- Quick KPI Row -->
	<div class="grid grid-cols-2 gap-3 sm:grid-cols-3">
		<div class="rounded-2xl border border-slate-200 bg-white p-4">
			<p class="text-xs font-medium text-[#52525B]">{t(data.locale, 'support.filterUnassigned')}</p>
			<p class="tabular-nums mt-1 text-2xl font-bold text-amber-700">{data.unassignedCount}</p>
		</div>
		<div class="rounded-2xl border border-slate-200 bg-white p-4">
			<p class="text-xs font-medium text-[#52525B]">{t(data.locale, 'support.filterMine')}</p>
			<p class="tabular-nums mt-1 text-2xl font-bold text-[#0066CC]">{data.myActiveCount}</p>
		</div>
		<div class="col-span-2 rounded-2xl border border-slate-200 bg-white p-4 sm:col-span-1">
			<p class="text-xs font-medium text-[#52525B]">{t(data.locale, 'support.totalMatching')}</p>
			<p class="tabular-nums mt-1 text-2xl font-bold text-[#111827]">{data.tickets.total}</p>
		</div>
	</div>

	<!-- Session Ownership Quick Tabs -->
	<div class="no-scrollbar flex flex-nowrap gap-1.5 overflow-x-auto sm:flex-wrap sm:overflow-visible">
		{#each assigneeTabs as tab (tab.id)}
			{@const isActive = data.filters.assignee === tab.id}
			<a
				href={tab.id ? `/staff/support?assignee=${tab.id}` : '/staff/support'}
				class="interactive-transition inline-flex min-h-[36px] shrink-0 items-center rounded-full border px-3.5 text-xs font-semibold no-underline {isActive
					? 'border-[#0066CC] bg-[#0066CC] text-white'
					: 'border-slate-200 bg-white text-slate-700 hover:border-[#0066CC] hover:bg-[#EFF6FF] hover:text-[#004C99]'}"
			>
				{tab.label}
			</a>
		{/each}
	</div>

	<!-- Filter & Search Form -->
	<form
		method="GET"
		action="/staff/support"
		class="rounded-2xl border border-slate-200 bg-white p-4 grid grid-cols-1 gap-3 sm:grid-cols-12"
	>
		{#if data.filters.assignee}
			<input type="hidden" name="assignee" value={data.filters.assignee} />
		{/if}
		<div class="sm:col-span-5">
			<label class="relative block">
				<span class="sr-only">{t(data.locale, 'common.search')}</span>
				<Search class="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-500" aria-hidden="true" />
				<input
					type="search"
					name="q"
					value={data.filters.q}
					placeholder={t(data.locale, 'support.staffSearchPlaceholder')}
					class="min-h-[40px] w-full rounded-xl border border-slate-300 bg-[#F8FAFC] pr-3 pl-9 text-sm text-slate-900 focus:border-[#0066CC] focus:bg-white"
				/>
			</label>
		</div>
		<div class="sm:col-span-3">
			<select
				name="status"
				value={data.filters.status}
				aria-label="Status"
				class="min-h-[40px] w-full rounded-xl border border-slate-300 bg-[#F8FAFC] px-3 text-sm text-slate-900 focus:border-[#0066CC] focus:bg-white"
			>
				<option value="">{t(data.locale, 'common.all')} Status</option>
				<option value="open">{t(data.locale, 'support.status.open')}</option>
				<option value="in_progress">{t(data.locale, 'support.status.in_progress')}</option>
				<option value="resolved">{t(data.locale, 'support.status.resolved')}</option>
				<option value="closed">{t(data.locale, 'support.status.closed')}</option>
			</select>
		</div>
		<div class="sm:col-span-2">
			<select
				name="category"
				value={data.filters.category}
				aria-label={t(data.locale, 'support.fieldCategory')}
				class="min-h-[40px] w-full rounded-xl border border-slate-300 bg-[#F8FAFC] px-3 text-sm text-slate-900 focus:border-[#0066CC] focus:bg-white"
			>
				<option value="">{t(data.locale, 'common.all')}</option>
				<option value="payment">{t(data.locale, 'support.category.payment')}</option>
				<option value="refund">{t(data.locale, 'support.category.refund')}</option>
				<option value="schedule">{t(data.locale, 'support.category.schedule')}</option>
				<option value="checkin">{t(data.locale, 'support.category.checkin')}</option>
				<option value="account">{t(data.locale, 'support.category.account')}</option>
				<option value="other">{t(data.locale, 'support.category.other')}</option>
			</select>
		</div>
		<div class="sm:col-span-2">
			<button
				type="submit"
				class="interactive-transition min-h-[40px] w-full rounded-xl bg-[#0066CC] px-4 text-sm font-semibold text-white hover:bg-[#0052A3]"
			>
				{t(data.locale, 'common.filter')}
			</button>
		</div>
	</form>

	<!-- Ticket Queue -->
	{#if data.tickets.items.length === 0}
		<div class="rounded-2xl border border-dashed border-slate-200 bg-white px-6 py-12 text-center space-y-2">
			<CheckCircle2 class="mx-auto h-8 w-8 text-emerald-700" aria-hidden="true" />
			<p class="text-sm font-bold text-slate-900">{t(data.locale, 'support.staffEmptyTitle')}</p>
			<p class="text-xs text-[#52525B]">{t(data.locale, 'support.staffEmptyBody')}</p>
		</div>
	{:else}
		<div class="space-y-3">
			{#each data.tickets.items as ticket (ticket.id)}
				{@const isMine = Boolean(ticket.assignedStaffId && ticket.assignedStaffId === data.user?.id)}
				{@const isOther = Boolean(ticket.assignedStaffId && ticket.assignedStaffId !== data.user?.id)}
				{@const assignState = getSupportAssignmentDisplayState(ticket)}
				<article class="rounded-2xl border border-slate-200 bg-white p-4 transition-colors hover:border-[#0066CC]/45">
					<div class="flex flex-wrap items-start justify-between gap-3">
						<div class="min-w-0 flex-1 space-y-1.5">
							<div class="flex flex-wrap items-center gap-2">
								<CopyCodeButton
									code={ticket.ticketCode}
									locale={data.locale}
									label="kode tiket CS"
									size="xs"
								/>
								<SupportStatusBadge status={ticket.status} locale={data.locale} />
								<span class="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
									{t(data.locale, `support.category.${ticket.category}`)}
								</span>
								{#if ticket.priority === 'urgent'}
									<span class="rounded-md border border-red-200 bg-red-50 px-2 py-0.5 text-[11px] font-bold text-red-800">
										{t(data.locale, 'support.priority.urgent')}
									</span>
								{/if}
								{#if assignState === 'active_assigned' || assignState === 'closed_assigned'}
									<span
										class="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold {isMine && assignState === 'active_assigned'
											? 'bg-[#EFF6FF] text-[#004C99]'
											: 'bg-slate-100 text-slate-700'}"
									>
										<UserCheck class="h-3 w-3" aria-hidden="true" />
										<span>
											{isMine && assignState === 'active_assigned'
												? data.locale === 'id'
													? 'Ditangani Anda'
													: 'Assigned to you'
												: ticket.assignedStaffName ?? 'Petugas CS'}
										</span>
									</span>
								{:else if assignState === 'queued_returned'}
									<span class="rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
										{t(data.locale, 'support.requeuedWaitingLabel')}
									</span>
								{:else if assignState === 'closed_after_release'}
									<span class="rounded-md border border-slate-200 bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
										{t(data.locale, 'support.closedAfterReleaseLabel')}
										{#if ticket.lastHandledByStaffName}
											({ticket.lastHandledByStaffName})
										{/if}
									</span>
								{:else if assignState === 'closed_never_claimed'}
									<span class="rounded-md border border-slate-200 bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
										{t(data.locale, 'support.noAgentClosed')}
									</span>
								{:else}
									<span class="rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
										{t(data.locale, 'support.unassignedLabel')}
									</span>
								{/if}
								{#if ticket.pendingTakeoverByStaffId && ticket.status !== 'closed'}
									<span class="inline-flex items-center gap-1 rounded-md border border-sky-200 bg-sky-50 px-2 py-0.5 text-[11px] font-semibold text-[#004C99]">
										<ArrowRightLeft class="h-3 w-3" aria-hidden="true" />
										<span>{t(data.locale, 'support.takeoverPendingBadge')}</span>
									</span>
								{/if}
								{#if ticket.csatRating !== null}
									<span class="inline-flex items-center gap-1 rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-900 tabular-nums">
										<Star class="h-3 w-3 fill-amber-400 text-amber-500" aria-hidden="true" />
										<span>{ticket.csatRating}/5</span>
									</span>
								{/if}
								{#if ticket.bookingCode}
									<CopyCodeButton
										code={ticket.bookingCode}
										locale={data.locale}
										label="kode booking"
										size="xs"
									/>
								{/if}
							</div>

							<a
								href={`/staff/support/${ticket.ticketCode}`}
								class="block text-sm font-bold text-[#111827] no-underline hover:text-[#0066CC]"
							>
								{ticket.subject}
							</a>
							<p class="line-clamp-2 text-xs text-[#52525B]">{ticket.lastMessagePreview}</p>
						</div>

						<a
							href={`/staff/support/${ticket.ticketCode}`}
							class="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold no-underline {ticket.status === 'closed'
								? 'border border-slate-300 bg-slate-50 text-slate-700 hover:border-[#0066CC] hover:bg-[#EFF6FF] hover:text-[#004C99]'
								: isOther
									? 'border border-slate-300 bg-white text-slate-800 hover:border-[#0066CC] hover:bg-[#EFF6FF] hover:text-[#004C99]'
									: 'bg-[#0066CC] text-white hover:bg-[#0052A3]'}"
						>
							{#if ticket.status === 'closed'}
								<Archive class="h-3.5 w-3.5" aria-hidden="true" />
								<span>{t(data.locale, 'support.viewArchive')}</span>
							{:else if isOther}
								<Eye class="h-3.5 w-3.5" aria-hidden="true" />
								<span>{t(data.locale, 'support.observeTicket')}</span>
							{:else}
								<Headphones class="h-3.5 w-3.5" aria-hidden="true" />
								<span>{t(data.locale, 'support.handleTicket')}</span>
							{/if}
							<ArrowRight class="h-3.5 w-3.5" aria-hidden="true" />
						</a>
					</div>

					<div class="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 text-[11px] text-[#52525B]">
						<span>
							<strong class="text-slate-800">{ticket.customerName}</strong> ({ticket.customerEmail}) ·
							{t(data.locale, 'support.messageCount', { count: ticket.messageCount })}
						</span>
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
			basePath="/staff/support"
			query={{
				...(data.filters.status ? { status: data.filters.status } : {}),
				...(data.filters.category ? { category: data.filters.category } : {}),
				...(data.filters.assignee ? { assignee: data.filters.assignee } : {}),
				...(data.filters.q ? { q: data.filters.q } : {})
			}}
			locale={data.locale}
		/>
	{/if}
</StaffShell>

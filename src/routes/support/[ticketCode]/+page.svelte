<!-- Copyright (C) 2026 Transport Reservation Contributors -->
<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->

<script lang="ts">
	import { onDestroy, onMount } from 'svelte';
	import { enhance } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import {
		AlertCircle,
		ArrowLeft,
		CheckCircle2,
		Clock,
		Headphones,
		MessageSquarePlus,
		RotateCcw,
		Star,
		Ticket,
		XCircle
	} from '@lucide/svelte';
	import type { PageData, ActionData } from './$types';
	import type { SupportTicketDetail } from '#lib/domain/support.ts';
	import {
		formatCountdownMmSs,
		getQueueDeadline,
		getResolveDeadline,
		getSupportAssignmentDisplayState
	} from '#lib/domain/support-lifecycle.ts';
	import { formatZonedDateTime } from '#lib/domain/time.ts';
	import { t } from '#lib/i18n/index.ts';
	import SupportChatThread from '#lib/components/support/SupportChatThread.svelte';
	import ConfirmDialog from '#lib/components/ui/ConfirmDialog.svelte';
	import CopyCodeButton from '#lib/components/ui/CopyCodeButton.svelte';
	import StatusBadge from '#lib/components/ui/StatusBadge.svelte';
	import SupportStatusBadge from '#lib/components/ui/SupportStatusBadge.svelte';

	interface Props {
		data: PageData;
		form: ActionData;
	}

	let { data, form }: Props = $props();
	let replyBody = $state('');
	let liveTicket = $state<SupportTicketDetail | null>(null);
	let showEndDialog = $state(false);
	let endFormEl: HTMLFormElement | undefined = $state();
	let selectedRating = $state(5);
	let ratingComment = $state('');
	let submittingRating = $state(false);
	let nowMs = $state(Date.now());
	let tickTimer: ReturnType<typeof setInterval> | null = null;
	let expirySyncTimer: ReturnType<typeof setTimeout> | null = null;
	let lastSyncedExpiryKey = $state('');

	onMount(() => {
		tickTimer = setInterval(() => {
			nowMs = Date.now();
		}, 1000);
	});

	onDestroy(() => {
		if (tickTimer) clearInterval(tickTimer);
		if (expirySyncTimer) clearTimeout(expirySyncTimer);
	});

	$effect(() => {
		liveTicket = data.ticket;
	});

	const ticket = $derived(liveTicket ?? data.ticket);
	const isOwner = $derived(data.user?.id === ticket.userId);
	const isArchived = $derived(ticket.status === 'closed');
	const canCustomerReply = $derived(ticket.status !== 'closed' && isOwner);
	const assignmentState = $derived(getSupportAssignmentDisplayState(ticket));
	const effectiveHandlerId = $derived(ticket.assignedStaffId ?? ticket.lastHandledByStaffId);
	const effectiveHandlerName = $derived(ticket.assignedStaffName ?? ticket.lastHandledByStaffName);
	const canSubmitRating = $derived(
		isOwner &&
			effectiveHandlerId !== null &&
			ticket.csatRating === null &&
			(ticket.status === 'resolved' || ticket.status === 'closed')
	);

	const queueCountdown = $derived.by(() => {
		const deadline = getQueueDeadline(ticket, data.automationConfig.queueTimeoutMinutes);
		if (!deadline) return '';
		return formatCountdownMmSs(deadline.getTime() - nowMs);
	});

	const resolveCountdown = $derived.by(() => {
		const deadline = getResolveDeadline(ticket, data.automationConfig.resolveTimeoutMinutes);
		if (!deadline) return '';
		return formatCountdownMmSs(deadline.getTime() - nowMs);
	});

	// Single-shot server sync when queue/resolve countdown reaches 00:00 so lazy expiry executes immediately
	$effect(() => {
		if (ticket.status === 'closed') return;
		const hitQueueZero = queueCountdown === '00:00';
		const hitResolveZero = resolveCountdown === '00:00';
		if (!hitQueueZero && !hitResolveZero) return;
		const syncKey = `${ticket.id}|${ticket.status}|${ticket.queuedAt.getTime()}|${ticket.resolvedAt?.getTime() ?? 0}`;
		if (lastSyncedExpiryKey === syncKey) return;
		lastSyncedExpiryKey = syncKey;
		if (expirySyncTimer) clearTimeout(expirySyncTimer);
		expirySyncTimer = setTimeout(() => {
			void invalidateAll();
		}, 1500);
	});
</script>

<svelte:head>
	<title>{ticket.ticketCode} — {t(data.locale, 'support.pageTitle')}</title>
</svelte:head>

<div class="mx-auto max-w-3xl space-y-5">
	<div class="flex flex-wrap items-center justify-between gap-2">
		<a
			href="/support"
			class="inline-flex min-h-[40px] items-center gap-1.5 text-sm font-medium text-[#0066CC] no-underline hover:underline"
		>
			<ArrowLeft class="h-4 w-4" aria-hidden="true" />
			<span>{t(data.locale, 'support.backToSupport')}</span>
		</a>
		<CopyCodeButton
			code={ticket.ticketCode}
			locale={data.locale}
			label="kode tiket CS"
			size="md"
		/>
	</div>

	{#if form?.errorCode}
		<div
			role="alert"
			class="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
		>
			<AlertCircle class="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
			<span>{t(data.locale, `error.${form.errorCode}`)}</span>
		</div>
	{/if}

	<!-- Ticket Summary & Live Session Status Header -->
	<section class="rounded-2xl border border-black/10 bg-white p-5 space-y-4">
		<div class="flex flex-wrap items-start justify-between gap-3">
			<div class="space-y-1.5">
				<div class="flex flex-wrap items-center gap-2">
					<SupportStatusBadge status={ticket.status} locale={data.locale} />
					<span class="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
						{t(data.locale, `support.category.${ticket.category}`)}
					</span>
					{#if ticket.priority === 'urgent'}
						<span class="rounded-full border border-red-200 bg-red-50 px-2.5 py-0.5 text-xs font-semibold text-red-800">
							{t(data.locale, 'support.priority.urgent')}
						</span>
					{/if}
					{#if ticket.status === 'closed' && ticket.closedByRole === 'system'}
						<span class="rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
							{t(data.locale, 'support.closedBySystem')}
						</span>
					{/if}
				</div>
				<h1 class="text-lg font-bold text-[#111827]">{ticket.subject}</h1>
				<p class="tabular-nums text-xs text-[#52525B]">
					{t(data.locale, 'support.createdAt')}: {formatZonedDateTime(ticket.createdAt, data.timeZone, data.locale)}
				</p>
			</div>

			{#if isOwner && ticket.status !== 'closed'}
				<form bind:this={endFormEl} method="POST" action="?/close" use:enhance>
					<input type="hidden" name="reason" value="Diakhiri oleh pelanggan" />
					<button
						type="button"
						onclick={() => (showEndDialog = true)}
						class="interactive-transition inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-800 hover:border-red-400 hover:bg-red-50 hover:text-red-800"
					>
						<XCircle class="h-3.5 w-3.5" aria-hidden="true" />
						<span>{t(data.locale, 'support.endSessionButton')}</span>
					</button>
				</form>
			{/if}
		</div>

		<!-- Live Agent Assignment / Requeue / Closed Attribution Banner -->
		{#if assignmentState === 'queued_new'}
			<div class="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
				<Clock class="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
				<div class="space-y-1">
					<p class="font-bold">{t(data.locale, 'support.waitingQueueTitle')}</p>
					<p class="text-amber-800">{t(data.locale, 'support.waitingQueueDesc')}</p>
					{#if queueCountdown}
						<p class="font-semibold text-amber-950 tabular-nums">
							{t(data.locale, 'support.queueCountdownNotice', { countdown: queueCountdown })}
						</p>
					{/if}
				</div>
			</div>
		{:else if assignmentState === 'queued_returned'}
			<div class="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
				<Clock class="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
				<div class="space-y-1">
					<p class="font-bold">{t(data.locale, 'support.waitingNextAgentTitle')}</p>
					<p class="text-amber-800">
						{t(data.locale, 'support.waitingNextAgentDesc', {
							agent: ticket.lastHandledByStaffName ?? 'Petugas CS'
						})}
					</p>
					{#if queueCountdown}
						<p class="font-semibold text-amber-950 tabular-nums">
							{t(data.locale, 'support.queueCountdownNotice', { countdown: queueCountdown })}
						</p>
					{/if}
				</div>
			</div>
		{:else if assignmentState === 'active_assigned' && ticket.assignedStaffName}
			<div class="flex items-center gap-2.5 rounded-xl border border-[#0066CC]/20 bg-[#EFF6FF] px-4 py-2.5 text-xs text-[#004C99]">
				<Headphones class="h-4 w-4 shrink-0 text-[#0066CC]" aria-hidden="true" />
				<span>
					{t(data.locale, 'support.handledByAgent', { agent: ticket.assignedStaffName })}
				</span>
			</div>
		{:else if assignmentState === 'closed_assigned' && ticket.assignedStaffName}
			<div class="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-[#F8FAFC] px-4 py-2.5 text-xs text-slate-700">
				<Headphones class="h-4 w-4 shrink-0 text-slate-600" aria-hidden="true" />
				<span>
					{t(data.locale, 'support.closedHandledBy', { agent: ticket.assignedStaffName })}
				</span>
			</div>
		{:else if assignmentState === 'closed_after_release'}
			<div class="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-[#F8FAFC] px-4 py-2.5 text-xs text-slate-700">
				<Headphones class="h-4 w-4 shrink-0 text-slate-600" aria-hidden="true" />
				<span>
					{t(data.locale, 'support.closedAfterReleaseLabel')} ·
					{t(data.locale, 'support.lastHandledBy', {
						agent: ticket.lastHandledByStaffName ?? 'Petugas CS'
					})}
				</span>
			</div>
		{/if}

		{#if data.linkedBooking}
			<div class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-[#F8FAFC] px-4 py-3">
				<div class="flex items-center gap-2.5">
					<Ticket class="h-4 w-4 shrink-0 text-[#0066CC]" aria-hidden="true" />
					<div>
						<p class="text-xs font-semibold text-[#111827]">
							{data.linkedBooking.originCity} → {data.linkedBooking.destinationCity}
						</p>
						<p class="tabular-nums text-[11px] text-[#52525B]">
							{formatZonedDateTime(data.linkedBooking.departureAt, data.timeZone, data.locale)}
						</p>
					</div>
				</div>
				<div class="flex items-center gap-2">
					<StatusBadge status={data.linkedBooking.status} locale={data.locale} />
					<a
						href={`/bookings/${data.linkedBooking.bookingCode}`}
						class="rounded-lg bg-[#EFF6FF] px-2.5 py-1.5 font-mono text-xs font-bold text-[#004C99] no-underline hover:bg-[#DBEAFE]"
					>
						{data.linkedBooking.bookingCode}
					</a>
				</div>
			</div>
		{/if}
	</section>

	<!-- Real-Time SSE Conversation Thread -->
	<SupportChatThread
		ticketCode={ticket.ticketCode}
		initialMessages={ticket.messages}
		locale={data.locale}
		timeZone={data.timeZone}
		viewerRole="customer"
		bind:replyBody
		canReply={canCustomerReply}
		{isArchived}
		lockedTitle={ticket.status === 'closed' ? t(data.locale, 'support.sessionClosedTitle') : ''}
		lockedDescription={ticket.status === 'closed'
			? ticket.closeReason || t(data.locale, 'support.sessionClosedDesc')
			: ''}
		onTicketSync={(updated) => (liveTicket = updated)}
	>
		{#snippet afterMessages()}
			<!-- Traveloka Resolution Confirmation Card when Staff marks 'resolved' -->
			{#if isOwner && ticket.status === 'resolved'}
				<div class="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 space-y-3">
					<div class="flex items-start gap-2.5">
						<CheckCircle2 class="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" aria-hidden="true" />
						<div class="space-y-1">
							<p class="text-sm font-bold text-emerald-950">
								{t(data.locale, 'support.resolutionConfirmTitle')}
							</p>
							<p class="text-xs text-emerald-900">
								{t(data.locale, 'support.resolutionConfirmDesc')}
							</p>
							{#if resolveCountdown}
								<p class="flex items-center gap-1.5 text-xs font-semibold text-emerald-950 tabular-nums">
									<Clock class="h-3.5 w-3.5 shrink-0 text-emerald-700" aria-hidden="true" />
									<span>{t(data.locale, 'support.resolveCountdownNotice', { countdown: resolveCountdown })}</span>
								</p>
							{/if}
						</div>
					</div>
					<div class="flex flex-wrap gap-2">
						<form method="POST" action="?/close" use:enhance>
							<input type="hidden" name="reason" value="Dikonfirmasi selesai oleh pelanggan" />
							<button
								type="submit"
								class="interactive-transition inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-emerald-700 px-4 text-xs font-semibold text-white hover:bg-emerald-800"
							>
								<CheckCircle2 class="h-3.5 w-3.5" aria-hidden="true" />
								<span>{t(data.locale, 'support.confirmResolvedClose')}</span>
							</button>
						</form>
						<form method="POST" action="?/reopen" use:enhance>
							<button
								type="submit"
								class="interactive-transition inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 text-xs font-semibold text-slate-800 hover:border-[#0066CC] hover:bg-[#EFF6FF] hover:text-[#004C99]"
							>
								<RotateCcw class="h-3.5 w-3.5 text-[#0066CC]" aria-hidden="true" />
								<span>{t(data.locale, 'support.continueChatButton')}</span>
							</button>
						</form>
					</div>
				</div>
			{/if}
		{/snippet}
	</SupportChatThread>

	<!-- Traveloka-Style Post-Session CSAT Rating Card (1-5 Stars, eligible if any human agent handled the ticket) -->
	{#if canSubmitRating}
		<section class="rounded-2xl border border-[#0066CC]/20 bg-[#F8FAFC] p-5 space-y-4">
			<div class="space-y-1">
				<h2 class="text-sm font-bold text-[#111827]">{t(data.locale, 'support.csatTitle')}</h2>
				<p class="text-xs text-[#52525B]">{t(data.locale, 'support.csatSubtitle')}</p>
				{#if effectiveHandlerName}
					<p class="text-xs font-medium text-[#004C99]">
						{t(data.locale, 'support.csatForAgent', { agent: effectiveHandlerName })}
					</p>
				{/if}
			</div>

			<form
				method="POST"
				action="?/rate"
				use:enhance={() => {
					submittingRating = true;
					return async ({ update }) => {
						submittingRating = false;
						await update();
					};
				}}
				class="space-y-3"
			>
				<input type="hidden" name="rating" value={selectedRating} />
				<div class="flex items-center gap-1.5" role="radiogroup" aria-label={t(data.locale, 'support.csatTitle')}>
					{#each [1, 2, 3, 4, 5] as star (star)}
						<button
							type="button"
							role="radio"
							aria-checked={selectedRating === star}
							aria-label={`${star} / 5`}
							onclick={() => (selectedRating = star)}
							class="interactive-transition flex h-10 w-10 items-center justify-center rounded-xl border {star <= selectedRating
								? 'border-amber-400 bg-amber-50 text-amber-500'
								: 'border-slate-200 bg-white text-slate-300 hover:border-amber-300'}"
						>
							<Star
								class="h-5 w-5 {star <= selectedRating ? 'fill-amber-400 text-amber-500' : ''}"
								aria-hidden="true"
							/>
						</button>
					{/each}
					<span class="ml-2 text-xs font-bold text-[#111827] tabular-nums">{selectedRating}/5</span>
				</div>

				<textarea
					name="comment"
					maxlength="500"
					rows="2"
					bind:value={ratingComment}
					placeholder={t(data.locale, 'support.csatCommentPlaceholder')}
					class="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs text-slate-900"
				></textarea>

				<button
					type="submit"
					disabled={submittingRating}
					class="interactive-transition inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-[#0066CC] px-4 text-xs font-semibold text-white hover:bg-[#0052A3] disabled:opacity-55"
				>
					<Star class="h-3.5 w-3.5" aria-hidden="true" />
					<span>{submittingRating ? t(data.locale, 'common.loading') : t(data.locale, 'support.csatSubmit')}</span>
				</button>
			</form>
		</section>
	{:else if ticket.csatRating !== null}
		<section class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/60 px-5 py-4">
			<div class="space-y-1">
				<p class="text-xs font-bold text-emerald-950">{t(data.locale, 'support.csatThanks')}</p>
				<div class="flex items-center gap-1">
					{#each [1, 2, 3, 4, 5] as star (star)}
						<Star
							class="h-4 w-4 {star <= (ticket.csatRating ?? 0)
								? 'fill-amber-400 text-amber-500'
								: 'text-slate-300'}"
							aria-hidden="true"
						/>
					{/each}
					<span class="ml-1.5 text-xs font-bold text-[#111827] tabular-nums">{ticket.csatRating}/5</span>
				</div>
				{#if ticket.csatComment}
					<p class="text-xs text-[#374151]">“{ticket.csatComment}”</p>
				{/if}
			</div>
			{#if ticket.status === 'closed'}
				<a
					href="/support#create-ticket"
					class="interactive-transition inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#0066CC] px-4 text-xs font-semibold text-white no-underline hover:bg-[#0052A3]"
				>
					<MessageSquarePlus class="h-3.5 w-3.5" aria-hidden="true" />
					<span>{t(data.locale, 'support.startNewChat')}</span>
				</a>
			{/if}
		</section>
	{:else if ticket.status === 'closed'}
		<div class="flex justify-end">
			<a
				href="/support#create-ticket"
				class="interactive-transition inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#0066CC] px-4 text-xs font-semibold text-white no-underline hover:bg-[#0052A3]"
			>
				<MessageSquarePlus class="h-3.5 w-3.5" aria-hidden="true" />
				<span>{t(data.locale, 'support.startNewChat')}</span>
			</a>
		</div>
	{/if}
</div>

<ConfirmDialog
	opened={showEndDialog}
	title={t(data.locale, 'support.endSessionConfirmTitle')}
	message={t(data.locale, 'support.endSessionConfirmBody')}
	confirmLabel={t(data.locale, 'support.endSessionButton')}
	cancelLabel={t(data.locale, 'common.cancel')}
	tone="danger"
	onCancel={() => (showEndDialog = false)}
	onConfirm={() => {
		showEndDialog = false;
		endFormEl?.requestSubmit();
	}}
/>

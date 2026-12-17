<!-- Copyright (C) 2026 Transport Reservation Contributors -->
<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->

<script lang="ts">
	import { onDestroy, onMount } from 'svelte';
	import { enhance } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import {
		AlertCircle,
		ArrowLeft,
		ArrowRightLeft,
		CheckCircle2,
		Clock,
		Eye,
		Headphones,
		LogOut,
		ShieldAlert,
		Sparkles,
		Star,
		Ticket,
		UserCheck,
		XCircle
	} from '@lucide/svelte';
	import type { PageData, ActionData } from './$types';
	import type { SupportTicketDetail } from '#lib/domain/support.ts';
	import {
		canForceTakeover,
		formatCountdownMmSs,
		getQueueDeadline,
		getResolveDeadline,
		getSupportAssignmentDisplayState
	} from '#lib/domain/support-lifecycle.ts';
	import { formatIdr } from '#lib/domain/pricing.ts';
	import { formatZonedDateTime } from '#lib/domain/time.ts';
	import { t } from '#lib/i18n/index.ts';
	import StaffShell from '#lib/components/staff/StaffShell.svelte';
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
	let showRequestTakeoverDialog = $state(false);
	let showForceTakeoverDialog = $state(false);
	let showCloseDialog = $state(false);
	let requestTakeoverFormEl: HTMLFormElement | undefined = $state();
	let forceTakeoverFormEl: HTMLFormElement | undefined = $state();
	let closeFormEl: HTMLFormElement | undefined = $state();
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
	const currentUserId = $derived(data.user?.id ?? '');
	const isAdmin = $derived(data.user?.role === 'admin');
	const isSelfTicket = $derived(Boolean(currentUserId && ticket.userId === currentUserId));
	const isArchived = $derived(ticket.status === 'closed');
	const isUnassigned = $derived(!ticket.assignedStaffId);
	const isAssignedToMe = $derived(Boolean(ticket.assignedStaffId && ticket.assignedStaffId === currentUserId));
	const isAssignedToOther = $derived(Boolean(ticket.assignedStaffId && ticket.assignedStaffId !== currentUserId));
	const canStaffReply = $derived(ticket.status !== 'closed' && isAssignedToMe);
	const hasPendingTakeover = $derived(Boolean(ticket.pendingTakeoverByStaffId && ticket.status !== 'closed'));
	const isTakeoverRequestedByMe = $derived(
		Boolean(ticket.pendingTakeoverByStaffId && ticket.pendingTakeoverByStaffId === currentUserId)
	);
	const canAdminForce = $derived(
		isAdmin &&
			!isSelfTicket &&
			isAssignedToOther &&
			canForceTakeover(ticket, data.automationConfig.takeoverEscalationSeconds, new Date(nowMs))
	);
	const assignmentState = $derived(getSupportAssignmentDisplayState(ticket));
	const currentAgentDisplay = $derived(ticket.assignedStaffName ?? 'Petugas CS');
	const lastHandlerDisplay = $derived(ticket.lastHandledByStaffName ?? 'Petugas CS');
	const pendingRequesterDisplay = $derived(ticket.pendingTakeoverByStaffName ?? 'Petugas CS');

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

	const lockedInfo = $derived.by(() => {
		if (ticket.status === 'closed') {
			return {
				title: t(data.locale, 'support.sessionClosedTitle'),
				desc: ticket.closeReason || t(data.locale, 'support.sessionClosedStaffDesc')
			};
		}
		if (isSelfTicket) {
			return {
				title: t(data.locale, 'support.claimRequiredTitle'),
				desc: t(data.locale, 'support.selfClaimNotice')
			};
		}
		if (isUnassigned) {
			return {
				title: t(data.locale, 'support.claimRequiredTitle'),
				desc: t(data.locale, 'support.claimRequiredDesc')
			};
		}
		if (isAssignedToOther) {
			return {
				title: t(data.locale, 'support.observerModeTitle', {
					agent: currentAgentDisplay
				}),
				desc: t(data.locale, 'support.observerModeDesc')
			};
		}
		return { title: '', desc: '' };
	});

	const quickReplies = $derived(
		data.locale === 'id'
			? [
					{
						label: 'Konfirmasi Verifikasi Pembayaran',
						text: 'Halo, terima kasih telah menghubungi Nusalaju. Bukti pembayaran Anda sedang kami periksa di antrean verifikasi. Mohon tunggu 5–15 menit hingga status berubah menjadi Terkonfirmasi.'
					},
					{
						label: 'Panduan Refund & Pembatalan',
						text: 'Halo, pengajuan pembatalan/refund Anda telah kami catat. Dana pengembalian akan diproses ke rekening asal maksimal 1–3 hari kerja sesuai ketentuan operator.'
					},
					{
						label: 'Bantuan Check-In & E-Tiket',
						text: 'Halo, Anda dapat langsung menunjukkan QR e-tiket atau kode booking 8 karakter pada halaman Tiket Saya kepada petugas keberangkatan minimal 30 menit sebelum jadwal berangkat.'
					},
					{
						label: 'Konfirmasi Selesai',
						text: 'Halo, kendala Anda telah kami tindak lanjuti. Jika tidak ada kendala lain, kami akan menandai sesi ini selesai agar Anda dapat mengonfirmasi dan menutup percakapan. Terima kasih!'
					}
				]
			: [
					{
						label: 'Payment Verification Update',
						text: 'Hello, thank you for reaching out to Nusalaju. Your transfer receipt is currently being reviewed by our counter team. Please allow 5–15 minutes for confirmation.'
					},
					{
						label: 'Refund Processing Info',
						text: 'Hello, we have recorded your cancellation/refund request. Refunds are processed to the original bank account within 1–3 business days per operator policy.'
					},
					{
						label: 'Check-In & E-Ticket Guide',
						text: 'Hello, you can present your QR e-ticket or 8-character booking code from My Bookings to our boarding staff at least 30 minutes before departure.'
					},
					{
						label: 'Issue Resolved',
						text: 'Hello, we have completed the follow-up for your request. If everything is resolved, we will mark this session as resolved so you can confirm and close the chat. Thank you!'
					}
				]
	);
</script>

<svelte:head>
	<title>{ticket.ticketCode} — {t(data.locale, 'support.staffInboxTitle')}</title>
</svelte:head>

<StaffShell
	locale={data.locale}
	activePath="/staff/support"
	title={ticket.subject}
	subtitle={`${ticket.customerName} (${ticket.customerEmail})`}
	userRole={data.user?.role}
	pendingVerifications={data.pendingVerifications}
>
	<div class="flex flex-wrap items-center justify-between gap-2">
		<a
			href="/staff/support"
			class="inline-flex min-h-[38px] items-center gap-1.5 text-sm font-medium text-[#0066CC] no-underline hover:underline"
		>
			<ArrowLeft class="h-4 w-4" aria-hidden="true" />
			<span>{t(data.locale, 'support.backToInbox')}</span>
		</a>
		<div class="flex flex-wrap items-center gap-2">
			<CopyCodeButton
				code={ticket.ticketCode}
				locale={data.locale}
				label="kode tiket CS"
				size="sm"
			/>
			<SupportStatusBadge status={ticket.status} locale={data.locale} />
		</div>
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

	<!-- Prominent Agent Ownership & Two-Party Takeover Banners -->
	{#if ticket.status !== 'closed'}
		{#if isSelfTicket}
			<div class="flex items-start gap-2.5 rounded-2xl border border-slate-200 bg-slate-50 px-5 py-3.5 text-xs text-slate-800">
				<ShieldAlert class="mt-0.5 h-4 w-4 shrink-0 text-[#C2410C]" aria-hidden="true" />
				<p class="font-medium">{t(data.locale, 'support.selfClaimNotice')}</p>
			</div>
		{:else if isUnassigned}
			<div class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-5 py-3.5">
				<div class="flex items-start gap-2.5 text-xs text-amber-950">
					<Headphones class="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
					<div class="space-y-0.5">
						<p class="font-bold">
							{#if assignmentState === 'queued_returned'}
								{t(data.locale, 'support.requeuedWaitingLabel')}
							{:else}
								{t(data.locale, 'support.unclaimedQueueBannerTitle')}
							{/if}
						</p>
						{#if assignmentState === 'queued_returned'}
							<p class="font-medium text-amber-950">
								{t(data.locale, 'support.previouslyHandledBy', { agent: lastHandlerDisplay })}
							</p>
						{/if}
						<p class="text-amber-900">{t(data.locale, 'support.unclaimedQueueBannerDesc')}</p>
						{#if queueCountdown}
							<p class="flex items-center gap-1 font-semibold text-amber-950 tabular-nums">
								<Clock class="h-3.5 w-3.5 text-amber-700" aria-hidden="true" />
								<span>{t(data.locale, 'support.queueCountdownNotice', { countdown: queueCountdown })}</span>
							</p>
						{/if}
					</div>
				</div>
				<form method="POST" action="?/claim" use:enhance>
					<button
						type="submit"
						class="interactive-transition inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#0066CC] px-4 text-xs font-semibold text-white hover:bg-[#0052A3]"
					>
						<UserCheck class="h-4 w-4" aria-hidden="true" />
						<span>{t(data.locale, 'support.claimSessionButton')}</span>
					</button>
				</form>
			</div>
		{:else if isAssignedToMe && hasPendingTakeover}
			<!-- Current Owner receives Takeover Request -->
			<div class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#C2410C]/30 bg-[#FFF7ED] px-5 py-3.5">
				<div class="flex items-start gap-2.5 text-xs text-[#7C2D12]">
					<ArrowRightLeft class="mt-0.5 h-4 w-4 shrink-0 text-[#C2410C]" aria-hidden="true" />
					<div>
						<p class="font-bold">
							{t(data.locale, 'support.takeoverPendingBannerTitle', {
								agent: pendingRequesterDisplay
							})}
						</p>
						<p>{t(data.locale, 'support.takeoverPendingBannerBody')}</p>
					</div>
				</div>
				<div class="flex flex-wrap items-center gap-2">
					<form method="POST" action="?/approveTakeover" use:enhance>
						<button
							type="submit"
							class="interactive-transition inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-emerald-700 px-3.5 text-xs font-semibold text-white hover:bg-emerald-800"
						>
							<CheckCircle2 class="h-3.5 w-3.5" aria-hidden="true" />
							<span>{t(data.locale, 'support.approveTakeoverButton')}</span>
						</button>
					</form>
					<form method="POST" action="?/rejectTakeover" use:enhance>
						<button
							type="submit"
							class="interactive-transition inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-800 hover:border-red-400 hover:bg-red-50 hover:text-red-800"
						>
							<XCircle class="h-3.5 w-3.5" aria-hidden="true" />
							<span>{t(data.locale, 'support.rejectTakeoverButton')}</span>
						</button>
					</form>
				</div>
			</div>
		{:else if isAssignedToOther}
			<div class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-sky-200 bg-sky-50 px-5 py-3.5">
				<div class="flex items-start gap-2.5 text-xs text-sky-950">
					<Eye class="mt-0.5 h-4 w-4 shrink-0 text-[#0066CC]" aria-hidden="true" />
					<div class="space-y-0.5">
						<p class="font-bold">
							{t(data.locale, 'support.observerModeTitle', {
								agent: currentAgentDisplay
							})}
						</p>
						{#if isTakeoverRequestedByMe}
							<p class="font-semibold text-[#004C99]">
								{t(data.locale, 'support.waitingTakeoverTitle', { agent: currentAgentDisplay })}
							</p>
							<p class="text-sky-900">
								{t(data.locale, 'support.waitingTakeoverBody', { agent: currentAgentDisplay })}
							</p>
						{:else if hasPendingTakeover}
							<p class="font-semibold text-[#C2410C]">
								{t(data.locale, 'support.takeoverPendingBadge')} ({pendingRequesterDisplay})
							</p>
						{:else}
							<p class="text-sky-900">{t(data.locale, 'support.observerModeDesc')}</p>
						{/if}
					</div>
				</div>

				<div class="flex flex-wrap items-center gap-2">
					{#if isTakeoverRequestedByMe}
						<form method="POST" action="?/cancelTakeover" use:enhance>
							<button
								type="submit"
								class="interactive-transition inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-800 hover:border-red-400 hover:bg-red-50 hover:text-red-800"
							>
								<XCircle class="h-3.5 w-3.5" aria-hidden="true" />
								<span>{t(data.locale, 'support.cancelTakeoverButton')}</span>
							</button>
						</form>
					{:else if !hasPendingTakeover}
						<form bind:this={requestTakeoverFormEl} method="POST" action="?/requestTakeover" use:enhance>
							<button
								type="button"
								onclick={() => (showRequestTakeoverDialog = true)}
								class="interactive-transition inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#0066CC] bg-white px-3.5 text-xs font-semibold text-[#004C99] hover:bg-[#EFF6FF]"
							>
								<ArrowRightLeft class="h-3.5 w-3.5" aria-hidden="true" />
								<span>{t(data.locale, 'support.requestTakeoverButton')}</span>
							</button>
						</form>
					{/if}

					{#if canAdminForce}
						<form bind:this={forceTakeoverFormEl} method="POST" action="?/forceTakeover" use:enhance>
							<button
								type="button"
								onclick={() => (showForceTakeoverDialog = true)}
								class="interactive-transition inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#C2410C] px-3.5 text-xs font-semibold text-white hover:bg-[#9A3412]"
							>
								<ShieldAlert class="h-3.5 w-3.5" aria-hidden="true" />
								<span>{t(data.locale, 'support.forceTakeoverButton')}</span>
							</button>
						</form>
					{/if}
				</div>
			</div>
		{/if}
	{/if}

	<div class="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start">
		<!-- Real-Time SSE Conversation & Staff Quick Replies -->
		<div class="lg:col-span-8">
			<SupportChatThread
				ticketCode={ticket.ticketCode}
				initialMessages={ticket.messages}
				locale={data.locale}
				timeZone={data.timeZone}
				viewerRole="staff"
				bind:replyBody
				canReply={canStaffReply}
				{isArchived}
				lockedTitle={lockedInfo.title}
				lockedDescription={lockedInfo.desc}
				onTicketSync={(updated) => (liveTicket = updated)}
			>
				{#snippet beforeComposer()}
					<div class="border-t border-slate-100 pt-3 space-y-2">
						<p class="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700">
							<Sparkles class="h-3.5 w-3.5 text-[#0066CC]" aria-hidden="true" />
							<span>{t(data.locale, 'support.quickReplies')}</span>
						</p>
						<div class="flex flex-wrap gap-1.5">
							{#each quickReplies as tpl (tpl.label)}
								<button
									type="button"
									onclick={() => (replyBody = tpl.text)}
									class="interactive-transition rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:border-[#0066CC] hover:bg-[#EFF6FF] hover:text-[#004C99]"
								>
									{tpl.label}
								</button>
							{/each}
						</div>
					</div>
				{/snippet}
			</SupportChatThread>
		</div>

		<!-- Session Lifecycle Control Sidebar -->
		<aside class="space-y-4 lg:col-span-4">
			<div class="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
				<h3 class="text-xs font-bold tracking-wide text-slate-700 uppercase">
					{t(data.locale, 'support.sessionControlTitle')}
				</h3>

				<!-- Deterministic 6-State Agent Attribution Card -->
				<div class="rounded-xl bg-[#F8FAFC] px-3 py-2.5 text-xs space-y-1">
					<p class="text-[#52525B]">{t(data.locale, 'support.assignedAgentLabel')}</p>
					{#if assignmentState === 'active_assigned' || assignmentState === 'closed_assigned'}
						<p class="font-bold text-[#111827]">
							{currentAgentDisplay}
							{#if isAssignedToMe && assignmentState === 'active_assigned'}
								<span class="ml-1 text-[#0066CC]">({data.locale === 'id' ? 'Anda' : 'You'})</span>
							{/if}
						</p>
					{:else if assignmentState === 'queued_returned'}
						<p class="font-bold text-amber-800">{t(data.locale, 'support.requeuedWaitingLabel')}</p>
						<p class="text-[11px] text-[#52525B]">
							{t(data.locale, 'support.previouslyHandledBy', { agent: lastHandlerDisplay })}
						</p>
					{:else if assignmentState === 'closed_after_release'}
						<p class="font-bold text-[#111827]">{t(data.locale, 'support.closedAfterReleaseLabel')}</p>
						<p class="text-[11px] text-[#52525B]">
							{t(data.locale, 'support.lastHandledBy', { agent: lastHandlerDisplay })}
						</p>
					{:else if assignmentState === 'closed_never_claimed'}
						<p class="font-bold text-[#52525B]">{t(data.locale, 'support.noAgentClosed')}</p>
					{:else}
						<p class="font-bold text-amber-800">{t(data.locale, 'support.unassignedLabel')}</p>
					{/if}
				</div>

				{#if ticket.status !== 'closed'}
					<div class="space-y-2">
						{#if isUnassigned && !isSelfTicket}
							<form method="POST" action="?/claim" use:enhance>
								<button
									type="submit"
									class="interactive-transition inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl bg-[#0066CC] px-4 text-xs font-semibold text-white hover:bg-[#0052A3]"
								>
									<UserCheck class="h-4 w-4" aria-hidden="true" />
									<span>{t(data.locale, 'support.claimSessionButton')}</span>
								</button>
							</form>
						{:else if isAssignedToMe}
							{#if ticket.status !== 'resolved'}
								<form method="POST" action="?/resolve" use:enhance>
									<button
										type="submit"
										class="interactive-transition inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-700 px-4 text-xs font-semibold text-white hover:bg-emerald-800"
									>
										<CheckCircle2 class="h-4 w-4" aria-hidden="true" />
										<span>{t(data.locale, 'support.markResolvedButton')}</span>
									</button>
								</form>
							{:else}
								<div class="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-[11px] font-medium text-emerald-900 space-y-1">
									<p>{t(data.locale, 'support.waitingCustomerConfirm')}</p>
									{#if resolveCountdown}
										<p class="font-bold tabular-nums">
											{t(data.locale, 'support.resolveCountdownNotice', { countdown: resolveCountdown })}
										</p>
									{/if}
								</div>
							{/if}

							<form method="POST" action="?/release" use:enhance>
								<button
									type="submit"
									class="interactive-transition inline-flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 text-xs font-semibold text-slate-800 hover:border-[#0066CC] hover:bg-[#EFF6FF] hover:text-[#004C99]"
								>
									<LogOut class="h-3.5 w-3.5" aria-hidden="true" />
									<span>{t(data.locale, 'support.releaseToQueueButton')}</span>
								</button>
							</form>

							<form bind:this={closeFormEl} method="POST" action="?/close" use:enhance>
								<input type="hidden" name="reason" value="Ditutup oleh petugas CS" />
								<button
									type="button"
									onclick={() => (showCloseDialog = true)}
									class="interactive-transition inline-flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-4 text-xs font-semibold text-red-800 hover:bg-red-100"
								>
									<XCircle class="h-3.5 w-3.5" aria-hidden="true" />
									<span>{t(data.locale, 'support.closeSessionStaffButton')}</span>
								</button>
							</form>
						{/if}
					</div>
				{:else}
					<div class="rounded-xl border border-slate-200 bg-[#F8FAFC] p-3 text-xs space-y-1 text-[#52525B]">
						<p class="font-bold text-[#111827]">{t(data.locale, 'support.sessionClosedTitle')}</p>
						{#if ticket.closedAt}
							<p class="tabular-nums">
								{formatZonedDateTime(ticket.closedAt, data.timeZone, data.locale)}
							</p>
						{/if}
						{#if ticket.closedByRole === 'system'}
							<p class="font-semibold text-[#111827]">{t(data.locale, 'support.closedBySystem')}</p>
						{/if}
						{#if ticket.closeReason}
							<p>{ticket.closeReason}</p>
						{/if}
					</div>
				{/if}
			</div>

			{#if ticket.csatRating !== null}
				<div class="rounded-2xl border border-amber-200 bg-amber-50/60 p-4 space-y-2">
					<h3 class="text-xs font-bold tracking-wide text-amber-950 uppercase">
						{t(data.locale, 'support.csatResultTitle')}
					</h3>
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
					{#if ticket.assignedStaffName || ticket.lastHandledByStaffName}
						<p class="text-[11px] text-amber-950">
							{t(data.locale, 'support.csatForAgent', {
								agent: ticket.assignedStaffName ?? ticket.lastHandledByStaffName ?? 'Petugas CS'
							})}
						</p>
					{/if}
					{#if ticket.csatComment}
						<p class="text-xs text-[#374151]">“{ticket.csatComment}”</p>
					{/if}
				</div>
			{/if}

			{#if data.linkedBooking}
				<div class="rounded-2xl border border-slate-200 bg-white p-4 space-y-2.5">
					<div class="flex items-center gap-2">
						<Ticket class="h-4 w-4 text-[#0066CC]" aria-hidden="true" />
						<h3 class="text-xs font-bold tracking-wide text-slate-700 uppercase">
							{t(data.locale, 'support.linkedBookingTitle')}
						</h3>
					</div>
					<div class="flex items-center justify-between gap-2">
						<CopyCodeButton
							code={data.linkedBooking.bookingCode}
							locale={data.locale}
							label="kode booking"
							size="sm"
						/>
						<StatusBadge status={data.linkedBooking.status} locale={data.locale} />
					</div>
					<p class="text-xs font-semibold text-[#111827]">
						{data.linkedBooking.originCity} → {data.linkedBooking.destinationCity}
					</p>
					<p class="tabular-nums text-xs text-[#52525B]">
						{formatZonedDateTime(data.linkedBooking.departureAt, data.timeZone, data.locale)}
					</p>
					<p class="tabular-nums text-xs font-bold text-[#C2410C]">
						{formatIdr(data.linkedBooking.totalAmountIdr, data.locale)}
					</p>
					<a
						href={`/staff/bookings?q=${encodeURIComponent(data.linkedBooking.bookingCode)}`}
						class="inline-flex min-h-[36px] w-full items-center justify-center rounded-xl bg-slate-100 px-3 text-xs font-semibold text-slate-800 no-underline hover:bg-[#EFF6FF] hover:text-[#004C99]"
					>
						{t(data.locale, 'support.inspectBookingInStaff')}
					</a>
				</div>
			{/if}
		</aside>
	</div>
</StaffShell>

<ConfirmDialog
	opened={showRequestTakeoverDialog}
	title={t(data.locale, 'support.requestTakeoverConfirmTitle', {
		agent: currentAgentDisplay
	})}
	message={t(data.locale, 'support.requestTakeoverConfirmBody', {
		agent: currentAgentDisplay
	})}
	confirmLabel={t(data.locale, 'support.requestTakeoverButton')}
	cancelLabel={t(data.locale, 'common.cancel')}
	onCancel={() => (showRequestTakeoverDialog = false)}
	onConfirm={() => {
		showRequestTakeoverDialog = false;
		requestTakeoverFormEl?.requestSubmit();
	}}
/>

<ConfirmDialog
	opened={showForceTakeoverDialog}
	title={t(data.locale, 'support.forceTakeoverConfirmTitle', {
		agent: currentAgentDisplay
	})}
	message={t(data.locale, 'support.forceTakeoverConfirmBody', {
		agent: currentAgentDisplay
	})}
	confirmLabel={t(data.locale, 'support.forceTakeoverButton')}
	cancelLabel={t(data.locale, 'common.cancel')}
	tone="danger"
	onCancel={() => (showForceTakeoverDialog = false)}
	onConfirm={() => {
		showForceTakeoverDialog = false;
		forceTakeoverFormEl?.requestSubmit();
	}}
/>

<ConfirmDialog
	opened={showCloseDialog}
	title={t(data.locale, 'support.closeStaffConfirmTitle')}
	message={t(data.locale, 'support.closeStaffConfirmBody')}
	confirmLabel={t(data.locale, 'support.closeSessionStaffButton')}
	cancelLabel={t(data.locale, 'common.cancel')}
	tone="danger"
	onCancel={() => (showCloseDialog = false)}
	onConfirm={() => {
		showCloseDialog = false;
		closeFormEl?.requestSubmit();
	}}
/>

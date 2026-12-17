<!-- Copyright (C) 2026 Transport Reservation Contributors -->
<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->

<script lang="ts">
	import type { Snippet } from 'svelte';
	import { onDestroy, onMount, tick } from 'svelte';
	import { enhance } from '$app/forms';
	import { Archive, Headphones, Info, Lock, Send, User, Wifi, WifiOff } from '@lucide/svelte';
	import type { Locale } from '#lib/domain/types.ts';
	import type {
		SupportMessage,
		SupportTicketDetail,
		SupportTicketStatus
	} from '#lib/domain/support.ts';
	import { formatZonedDateTime } from '#lib/domain/time.ts';
	import { t } from '#lib/i18n/index.ts';

	interface Props {
		ticketCode: string;
		initialMessages: SupportMessage[];
		locale: Locale;
		timeZone: string;
		viewerRole: 'customer' | 'staff';
		replyBody?: string;
		canReply?: boolean;
		isArchived?: boolean;
		lockedTitle?: string;
		lockedDescription?: string;
		onStatusSync?: (status: SupportTicketStatus) => void;
		onTicketSync?: (ticket: SupportTicketDetail) => void;
		beforeComposer?: Snippet;
		afterMessages?: Snippet;
	}

	let {
		ticketCode,
		initialMessages,
		locale,
		timeZone,
		viewerRole,
		replyBody = $bindable(''),
		canReply = true,
		isArchived = false,
		lockedTitle = '',
		lockedDescription = '',
		onStatusSync,
		onTicketSync,
		beforeComposer,
		afterMessages
	}: Props = $props();

	let messages = $state<SupportMessage[]>([]);
	let sending = $state(false);
	let connectionState = $state<'connecting' | 'connected' | 'reconnecting'>('connecting');
	let listEl: HTMLDivElement | undefined = $state();
	let formEl: HTMLFormElement | undefined = $state();

	let eventSource: EventSource | null = null;
	let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
	let reconnectAttempts = 0;

	function normalizeMessage(raw: SupportMessage): SupportMessage {
		return {
			...raw,
			messageType: raw.messageType ?? 'text',
			createdAt: raw.createdAt instanceof Date ? raw.createdAt : new Date(raw.createdAt)
		};
	}

	function normalizeTicket(raw: SupportTicketDetail): SupportTicketDetail {
		return {
			...raw,
			createdAt: raw.createdAt instanceof Date ? raw.createdAt : new Date(raw.createdAt),
			updatedAt: raw.updatedAt instanceof Date ? raw.updatedAt : new Date(raw.updatedAt),
			queuedAt: raw.queuedAt
				? raw.queuedAt instanceof Date
					? raw.queuedAt
					: new Date(raw.queuedAt)
				: raw.createdAt instanceof Date
					? raw.createdAt
					: new Date(raw.createdAt),
			firstClaimedAt: raw.firstClaimedAt
				? raw.firstClaimedAt instanceof Date
					? raw.firstClaimedAt
					: new Date(raw.firstClaimedAt)
				: null,
			resolvedAt: raw.resolvedAt
				? raw.resolvedAt instanceof Date
					? raw.resolvedAt
					: new Date(raw.resolvedAt)
				: null,
			pendingTakeoverRequestedAt: raw.pendingTakeoverRequestedAt
				? raw.pendingTakeoverRequestedAt instanceof Date
					? raw.pendingTakeoverRequestedAt
					: new Date(raw.pendingTakeoverRequestedAt)
				: null,
			closedAt: raw.closedAt
				? raw.closedAt instanceof Date
					? raw.closedAt
					: new Date(raw.closedAt)
				: null,
			ratedAt: raw.ratedAt ? (raw.ratedAt instanceof Date ? raw.ratedAt : new Date(raw.ratedAt)) : null,
			messages: (raw.messages ?? []).map(normalizeMessage)
		};
	}

	function mergeMessages(incoming: SupportMessage[]) {
		const map = new Map<string, SupportMessage>();
		for (const m of messages) {
			map.set(m.id, normalizeMessage(m));
		}
		for (const m of incoming) {
			map.set(m.id, normalizeMessage(m));
		}
		const merged = Array.from(map.values()).sort(
			(a, b) => a.createdAt.getTime() - b.createdAt.getTime()
		);
		const hadNew = merged.length > messages.length;
		messages = merged;
		return hadNew;
	}

	$effect(() => {
		messages = initialMessages.map(normalizeMessage);
	});

	$effect(() => {
		if (isArchived) {
			closeStream();
		}
	});

	async function scrollToBottomIfNeeded(force = false) {
		await tick();
		if (!listEl) return;
		const distanceFromBottom = listEl.scrollHeight - listEl.scrollTop - listEl.clientHeight;
		if (force || distanceFromBottom < 140) {
			listEl.scrollTop = listEl.scrollHeight;
		}
	}

	function handleStreamPayload(rawJson: string) {
		try {
			const parsed = JSON.parse(rawJson) as { ticket?: SupportTicketDetail };
			if (!parsed.ticket) return;
			const normalized = normalizeTicket(parsed.ticket);
			const hadNew = mergeMessages(normalized.messages);
			if (normalized.status && onStatusSync) {
				onStatusSync(normalized.status);
			}
			onTicketSync?.(normalized);
			if (hadNew) {
				void scrollToBottomIfNeeded(false);
			}
			if (normalized.status === 'closed') {
				closeStream();
			}
		} catch {
			// Ignore malformed payload
		}
	}

	function closeStream() {
		if (reconnectTimer) {
			clearTimeout(reconnectTimer);
			reconnectTimer = null;
		}
		if (eventSource) {
			eventSource.close();
			eventSource = null;
		}
	}

	function connectStream() {
		if (isArchived || typeof window === 'undefined' || !('EventSource' in window)) return;
		closeStream();
		connectionState = reconnectAttempts > 0 ? 'reconnecting' : 'connecting';

		const es = new EventSource(`/api/support/${encodeURIComponent(ticketCode)}/stream`);
		eventSource = es;

		es.addEventListener('snapshot', (ev) => {
			connectionState = 'connected';
			reconnectAttempts = 0;
			handleStreamPayload((ev as MessageEvent<string>).data);
		});

		es.addEventListener('update', (ev) => {
			connectionState = 'connected';
			reconnectAttempts = 0;
			handleStreamPayload((ev as MessageEvent<string>).data);
		});

		es.onerror = () => {
			es.close();
			if (eventSource === es) eventSource = null;
			if (isArchived) return;
			connectionState = 'reconnecting';
			reconnectAttempts += 1;
			const delay = Math.min(15_000, 1500 * Math.pow(1.6, Math.min(reconnectAttempts, 5)));
			reconnectTimer = setTimeout(connectStream, delay);
		};
	}

	function handleKeydown(event: KeyboardEvent) {
		if ((event.ctrlKey || event.metaKey) && event.key === 'Enter' && !sending && canReply) {
			event.preventDefault();
			formEl?.requestSubmit();
		}
	}

	onMount(() => {
		void scrollToBottomIfNeeded(true);
		if (!isArchived) {
			connectStream();
		}
	});

	onDestroy(closeStream);
</script>

<section class="rounded-2xl border border-black/10 bg-white p-5 space-y-4">
	<div class="flex flex-wrap items-center justify-between gap-2 border-b border-black/8 pb-3">
		<h2 class="text-sm font-bold text-[#111827]">{t(locale, 'support.conversationTitle')}</h2>
		{#if isArchived}
			<span
				role="status"
				class="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-[#F8FAFC] px-2.5 py-0.5 text-xs font-medium text-[#52525B]"
			>
				<Archive class="h-3.5 w-3.5" aria-hidden="true" />
				<span>{t(locale, 'support.archivedTranscript')}</span>
			</span>
		{:else}
			<span
				role="status"
				aria-live="polite"
				class="inline-flex items-center gap-1.5 text-xs font-medium {connectionState === 'connected'
					? 'text-emerald-700'
					: 'text-[#52525B]'}"
			>
				{#if connectionState === 'connected'}
					<Wifi class="h-3.5 w-3.5" aria-hidden="true" />
					<span>{t(locale, 'support.realtimeConnected')}</span>
				{:else}
					<WifiOff class="h-3.5 w-3.5" aria-hidden="true" />
					<span>{t(locale, 'support.realtimeReconnecting')}</span>
				{/if}
			</span>
		{/if}
	</div>

	<div
		bind:this={listEl}
		class="max-h-[480px] space-y-3 overflow-y-auto pr-1"
		aria-live="polite"
		aria-relevant="additions"
	>
		{#each messages as msg (msg.id)}
			{#if msg.messageType === 'system'}
				<!-- Traveloka-style Centered System Timeline Event -->
				<div class="flex justify-center py-1">
					<div class="inline-flex max-w-[92%] items-center gap-1.5 rounded-full border border-slate-200 bg-[#F8FAFC] px-3.5 py-1.5 text-center text-[11px] font-medium text-[#52525B]">
						<Info class="h-3.5 w-3.5 shrink-0 text-[#0066CC]" aria-hidden="true" />
						<span>{msg.body}</span>
						<span class="tabular-nums text-[10px] text-slate-500">
							· {formatZonedDateTime(msg.createdAt, timeZone, locale)}
						</span>
					</div>
				</div>
			{:else}
				{@const isStaffMsg = msg.senderRole === 'staff' || msg.senderRole === 'admin'}
				{@const isOwnMessage = viewerRole === 'staff' ? isStaffMsg : !isStaffMsg}
				<div class="flex {isOwnMessage ? 'justify-end' : 'justify-start'}">
					<div
						class="max-w-[85%] rounded-2xl border px-4 py-3 space-y-1.5 {isStaffMsg
							? 'border-[#0066CC]/25 bg-[#EFF6FF] text-[#111827]'
							: 'border-slate-200 bg-[#F8FAFC] text-[#111827]'}"
					>
						<div class="flex flex-wrap items-center gap-2 text-[11px]">
							{#if isStaffMsg}
								<span class="inline-flex items-center gap-1 font-bold text-[#0066CC]">
									<Headphones class="h-3 w-3" aria-hidden="true" />
									<span>{msg.senderName} ({t(locale, 'support.csBadge')})</span>
								</span>
							{:else}
								<span class="inline-flex items-center gap-1 font-bold text-slate-800">
									<User class="h-3 w-3" aria-hidden="true" />
									<span>{msg.senderName}</span>
								</span>
							{/if}
							<span class="tabular-nums text-[#52525B]">
								{formatZonedDateTime(msg.createdAt, timeZone, locale)}
							</span>
						</div>
						<p class="whitespace-pre-wrap text-sm leading-relaxed text-[#111827]">{msg.body}</p>
					</div>
				</div>
			{/if}
		{/each}
	</div>

	{#if afterMessages}
		{@render afterMessages()}
	{/if}

	{#if canReply}
		{#if beforeComposer}
			{@render beforeComposer()}
		{/if}

		<form
			bind:this={formEl}
			method="POST"
			action="?/reply"
			use:enhance={() => {
				sending = true;
				return async ({ result, update }) => {
					sending = false;
					if (result.type === 'success') {
						replyBody = '';
						await update({ reset: false, invalidateAll: false });
						void scrollToBottomIfNeeded(true);
					} else {
						await update({ reset: false });
					}
				};
			}}
			class="border-t border-slate-100 pt-4 space-y-3"
		>
			<label class="block">
				<span class="mb-1 flex items-baseline justify-between gap-2 text-xs font-semibold text-slate-700">
					<span>{t(locale, 'support.replyLabel')}</span>
					<span class="font-normal text-[#52525B]">{t(locale, 'support.shortcutHint')}</span>
				</span>
				<textarea
					name="body"
					required
					minlength="1"
					maxlength="2000"
					rows={viewerRole === 'staff' ? 4 : 3}
					bind:value={replyBody}
					onkeydown={handleKeydown}
					placeholder={viewerRole === 'staff'
						? t(locale, 'support.staffReplyPlaceholder')
						: t(locale, 'support.replyPlaceholder')}
					class="w-full rounded-xl border border-slate-300 bg-[#F8FAFC] px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#0066CC] focus:bg-white"
				></textarea>
			</label>
			<div class="flex justify-end">
				<button
					type="submit"
					disabled={sending}
					class="interactive-transition inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#0066CC] px-5 text-sm font-semibold text-white hover:bg-[#0052A3] disabled:opacity-55"
				>
					<Send class="h-4 w-4" aria-hidden="true" />
					<span>{sending ? t(locale, 'common.loading') : t(locale, 'support.sendReply')}</span>
				</button>
			</div>
		</form>
	{:else if lockedTitle}
		<div class="flex items-start gap-3 rounded-xl border border-slate-200 bg-[#F8FAFC] p-4">
			<Lock class="mt-0.5 h-4 w-4 shrink-0 text-[#52525B]" aria-hidden="true" />
			<div class="space-y-0.5">
				<p class="text-xs font-bold text-[#111827]">{lockedTitle}</p>
				{#if lockedDescription}
					<p class="text-xs leading-relaxed text-[#52525B]">{lockedDescription}</p>
				{/if}
			</div>
		</div>
	{/if}
</section>

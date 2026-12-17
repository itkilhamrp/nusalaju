<!-- Copyright (C) 2026 Transport Reservation Contributors -->
<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->

<script lang="ts">
	import { AlertCircle, CheckCircle2, X } from '@lucide/svelte';

	interface Props {
		message: string | null;
		tone?: 'success' | 'error';
		onDismiss?: () => void;
		closeLabel?: string;
	}

	let { message, tone = 'success', onDismiss, closeLabel = 'Tutup' }: Props = $props();

	let dismissedKey = $state<string | null>(null);
	const visible = $derived(Boolean(message) && dismissedKey !== message);

	$effect(() => {
		if (!message) return;
		dismissedKey = null;
		const timer = setTimeout(() => {
			dismissedKey = message;
			onDismiss?.();
		}, 3500);
		return () => clearTimeout(timer);
	});

	function dismiss() {
		dismissedKey = message;
		onDismiss?.();
	}
</script>

{#if visible && message}
	<div
		role={tone === 'error' ? 'alert' : 'status'}
		aria-live="polite"
		class="no-print fixed bottom-20 right-4 z-50 flex max-w-sm items-center gap-2.5 rounded-2xl border px-4 py-3 text-sm font-medium shadow-lg md:bottom-6 print:hidden {tone === 'error'
			? 'border-red-300 bg-red-50 text-red-800'
			: 'border-emerald-300 bg-emerald-50 text-emerald-900'}"
	>
		{#if tone === 'error'}
			<AlertCircle class="h-4 w-4 shrink-0 text-red-700" aria-hidden="true" />
		{:else}
			<CheckCircle2 class="h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
		{/if}
		<span class="min-w-0 flex-1 leading-snug">{message}</span>
		<button
			type="button"
			onclick={dismiss}
			aria-label={closeLabel}
			class="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-current opacity-75 transition-opacity hover:opacity-100"
		>
			<X class="h-4 w-4" aria-hidden="true" />
		</button>
	</div>
{/if}

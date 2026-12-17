<!-- Copyright (C) 2026 Transport Reservation Contributors -->
<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->

<script lang="ts">
	import { CheckCircle2, AlertCircle } from '@lucide/svelte';
	import type { Locale } from '#lib/domain/types.ts';
	import {
		PHONE_MAX_DIGITS,
		PHONE_MIN_DIGITS,
		isValidPhoneDigits,
		sanitizePhoneDigits
	} from '#lib/domain/phone.ts';

	interface Props {
		id?: string;
		name: string;
		value?: string;
		required?: boolean;
		disabled?: boolean;
		placeholder?: string;
		locale?: Locale;
		class?: string;
		showHint?: boolean;
	}

	let {
		id,
		name,
		value = $bindable(''),
		required = true,
		disabled = false,
		placeholder = '081234567890',
		locale = 'id',
		class: className = 'min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900',
		showHint = true
	}: Props = $props();

	let touched = $state(false);
	let blockedNonDigit = $state(false);
	let blockedTimer: ReturnType<typeof setTimeout> | null = null;

	const ALLOWED_CONTROL_KEYS = new Set([
		'Backspace',
		'Delete',
		'Tab',
		'Enter',
		'Escape',
		'ArrowLeft',
		'ArrowRight',
		'ArrowUp',
		'ArrowDown',
		'Home',
		'End'
	]);

	function flashBlockedHint() {
		blockedNonDigit = true;
		if (blockedTimer) clearTimeout(blockedTimer);
		blockedTimer = setTimeout(() => {
			blockedNonDigit = false;
		}, 1800);
	}

	function handleKeydown(event: KeyboardEvent) {
		if (event.ctrlKey || event.metaKey || event.altKey) return;
		if (ALLOWED_CONTROL_KEYS.has(event.key)) return;
		// Allow IME composition (mobile keyboards) to be sanitized cleanly in oninput
		if (event.key === 'Process' || event.key === 'Unidentified') return;
		if (!/^[0-9]$/.test(event.key)) {
			event.preventDefault();
			flashBlockedHint();
		}
	}

	function handleInput(event: Event) {
		const target = event.currentTarget as HTMLInputElement;
		const raw = target.value;
		const clean = sanitizePhoneDigits(raw);
		if (raw !== clean) {
			flashBlockedHint();
		}
		target.value = clean;
		value = clean;
	}

	function handlePaste(event: ClipboardEvent) {
		const pasted = event.clipboardData?.getData('text') ?? '';
		if (pasted && /\D/.test(pasted)) {
			flashBlockedHint();
		}
	}

	const digitsCount = $derived(value.length);
	const isValid = $derived(isValidPhoneDigits(value));
	const isTooShort = $derived(digitsCount > 0 && digitsCount < PHONE_MIN_DIGITS);
</script>

<div class="space-y-1">
	<input
		{id}
		{name}
		type="tel"
		inputmode="numeric"
		autocomplete="tel"
		pattern={`[0-9]{${PHONE_MIN_DIGITS},${PHONE_MAX_DIGITS}}`}
		minlength={PHONE_MIN_DIGITS}
		maxlength={PHONE_MAX_DIGITS}
		{required}
		{disabled}
		{placeholder}
		value={value}
		onkeydown={handleKeydown}
		oninput={handleInput}
		onpaste={handlePaste}
		onblur={() => (touched = true)}
		aria-invalid={touched && !isValid && (required || digitsCount > 0) ? 'true' : undefined}
		class={`tabular-nums ${className}`}
	/>

	{#if showHint}
		{#if blockedNonDigit}
			<p class="flex items-center gap-1 text-[11px] font-medium text-amber-800" role="status">
				<AlertCircle class="h-3 w-3 shrink-0" aria-hidden="true" />
				<span>
					{locale === 'id'
						? 'Hanya angka (0–9) yang diperbolehkan untuk nomor HP.'
						: 'Numbers only (0–9) are allowed for phone numbers.'}
				</span>
			</p>
		{:else if isTooShort}
			<p class="flex items-center gap-1 text-[11px] font-medium text-[#C2410C]">
				<AlertCircle class="h-3 w-3 shrink-0" aria-hidden="true" />
				<span>
					{locale === 'id'
						? `Minimal ${PHONE_MIN_DIGITS} digit angka (${digitsCount}/${PHONE_MIN_DIGITS}).`
						: `Minimum ${PHONE_MIN_DIGITS} digits (${digitsCount}/${PHONE_MIN_DIGITS}).`}
				</span>
			</p>
		{:else if isValid && digitsCount > 0}
			<p class="flex items-center gap-1 text-[11px] font-medium text-emerald-700">
				<CheckCircle2 class="h-3 w-3 shrink-0" aria-hidden="true" />
				<span>
					{locale === 'id'
						? `Nomor HP valid (${digitsCount} digit angka).`
						: `Valid phone number (${digitsCount} digits).`}
				</span>
			</p>
		{/if}
	{/if}
</div>

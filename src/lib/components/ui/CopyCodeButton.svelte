<!-- Copyright (C) 2026 Transport Reservation Contributors -->
<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->

<script lang="ts">
	import { Check, Copy } from '@lucide/svelte';
	import type { Locale } from '#lib/domain/types.ts';

	interface Props {
		code: string;
		locale: Locale;
		label?: string;
		size?: 'xs' | 'sm' | 'md' | 'lg';
		variant?: 'surface' | 'on-brand';
		stopPropagation?: boolean;
		class?: string;
	}

	let {
		code,
		locale,
		label,
		size = 'sm',
		variant = 'surface',
		stopPropagation = false,
		class: extraClass = ''
	}: Props = $props();

	let copied = $state(false);
	let resetTimer: ReturnType<typeof setTimeout> | undefined;

	const sizeClasses = $derived(
		size === 'xs'
			? 'min-h-[28px] px-2 py-0.5 text-xs gap-1 rounded-lg'
			: size === 'lg'
				? 'min-h-[40px] px-3 py-1.5 text-lg gap-2 rounded-xl'
				: size === 'md'
					? 'min-h-[36px] px-2.5 py-1 text-base gap-1.5 rounded-xl'
					: 'min-h-[32px] px-2.5 py-1 text-sm gap-1.5 rounded-lg'
	);

	const iconClass = $derived(size === 'xs' ? 'h-3 w-3' : size === 'lg' ? 'h-4 w-4' : 'h-3.5 w-3.5');

	const stateClasses = $derived(
		copied
			? 'border-emerald-300 bg-emerald-50 text-emerald-900 shadow-xs'
			: variant === 'on-brand'
				? 'border-white/90 bg-white text-slate-900 shadow-xs hover:border-white hover:bg-[#E8F2FF] hover:text-[#004C99]'
				: 'border-slate-200 bg-slate-50 text-slate-900 hover:border-[#0066CC] hover:bg-[#EFF6FF] hover:text-[#004C99]'
	);

	async function handleCopy(event: MouseEvent) {
		if (stopPropagation) {
			event.preventDefault();
			event.stopPropagation();
		}

		const value = code.trim();
		if (!value) return;

		let ok = false;
		if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
			try {
				await navigator.clipboard.writeText(value);
				ok = true;
			} catch {
				ok = false;
			}
		}

		if (!ok && typeof document !== 'undefined') {
			const textarea = document.createElement('textarea');
			textarea.value = value;
			textarea.setAttribute('readonly', '');
			textarea.style.position = 'fixed';
			textarea.style.opacity = '0';
			textarea.style.pointerEvents = 'none';
			document.body.appendChild(textarea);
			textarea.select();
			try {
				ok = document.execCommand('copy');
			} catch {
				ok = false;
			} finally {
				document.body.removeChild(textarea);
			}
		}

		if (ok) {
			copied = true;
			if (resetTimer) clearTimeout(resetTimer);
			resetTimer = setTimeout(() => {
				copied = false;
			}, 1800);
		}
	}

	const titleText = $derived(
		copied
			? locale === 'id'
				? 'Berhasil disalin ke clipboard'
				: 'Copied to clipboard'
			: locale === 'id'
				? `Klik untuk salin ${label ?? 'kode'} ${code}`
				: `Click to copy ${label ?? 'code'} ${code}`
	);
</script>

<button
	type="button"
	onclick={handleCopy}
	title={titleText}
	aria-label={titleText}
	class="interactive-transition inline-flex cursor-pointer items-center border font-mono font-bold tracking-wide focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0066CC] {sizeClasses} {stateClasses} {extraClass}"
>
	<span>{code}</span>
	{#if copied}
		<Check class="{iconClass} shrink-0 text-emerald-700" aria-hidden="true" />
		<span class="font-sans text-[11px] font-semibold text-emerald-900">
			{locale === 'id' ? 'Disalin' : 'Copied'}
		</span>
	{:else}
		<Copy class="{iconClass} shrink-0 text-slate-600" aria-hidden="true" />
	{/if}
</button>
<span class="sr-only" aria-live="polite">
	{copied ? (locale === 'id' ? `${code} disalin` : `${code} copied`) : ''}
</span>

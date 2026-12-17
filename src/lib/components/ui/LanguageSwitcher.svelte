<!-- Copyright (C) 2026 Transport Reservation Contributors -->
<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->

<script lang="ts">
	import { Check, ChevronDown } from '@lucide/svelte';
	import type { Locale } from '#lib/domain/types.ts';
	import { t } from '#lib/i18n/index.ts';

	interface Props {
		locale: Locale;
	}

	let { locale }: Props = $props();
	let open = $state(false);
	let busy = $state(false);
	let containerEl: HTMLDivElement | undefined = $state();

	function handleWindowClick(event: MouseEvent) {
		if (!open || !containerEl) return;
		if (!containerEl.contains(event.target as Node)) {
			open = false;
		}
	}

	function handleWindowKeydown(event: KeyboardEvent) {
		if (open && event.key === 'Escape') {
			open = false;
		}
	}

	async function switchLocale(target: Locale) {
		open = false;
		if (target === locale || busy) return;
		busy = true;
		try {
			await fetch('/api/locale', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ locale: target })
			});
			window.location.reload();
		} finally {
			busy = false;
		}
	}
</script>

<svelte:window onclick={handleWindowClick} onkeydown={handleWindowKeydown} />

<div bind:this={containerEl} class="relative">
	<button
		type="button"
		disabled={busy}
		aria-haspopup="menu"
		aria-expanded={open}
		aria-label={t(locale, 'locale.selectLanguage')}
		onclick={() => (open = !open)}
		class="interactive-transition inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-xl border border-black/12 bg-white px-2.5 text-[0.8125rem] font-semibold text-[#111827] hover:border-[#0066CC] hover:bg-[#EFF6FF] hover:text-[#004C99] disabled:opacity-60"
	>
		{#if locale === 'id'}
			<svg
				viewBox="0 0 24 16"
				class="h-3.5 w-5 shrink-0 overflow-hidden rounded-[3px] border border-black/15"
				aria-hidden="true"
			>
				<rect width="24" height="8" fill="#CE1126" />
				<rect y="8" width="24" height="8" fill="#FFFFFF" />
			</svg>
		{:else}
			<svg
				viewBox="0 0 24 16"
				class="h-3.5 w-5 shrink-0 overflow-hidden rounded-[3px] border border-black/15"
				aria-hidden="true"
			>
				<rect width="24" height="16" fill="#012169" />
				<path d="M0 0L24 16M24 0L0 16" stroke="#FFFFFF" stroke-width="3" />
				<path d="M0 0L24 16M24 0L0 16" stroke="#C8102E" stroke-width="1.4" />
				<path d="M12 0V16M0 8H24" stroke="#FFFFFF" stroke-width="5" />
				<path d="M12 0V16M0 8H24" stroke="#C8102E" stroke-width="2.6" />
			</svg>
		{/if}

		<span class="hidden text-[#52525B] sm:inline">IDR</span>
		<span class="hidden text-black/20 sm:inline" aria-hidden="true">|</span>
		<span class="uppercase">{locale}</span>
		<ChevronDown
			class="h-3.5 w-3.5 text-[#52525B] transition-transform duration-150 {open ? 'rotate-180' : ''}"
			aria-hidden="true"
		/>
	</button>

	{#if open}
		<div
			role="menu"
			aria-label={t(locale, 'locale.selectLanguage')}
			class="absolute right-0 z-50 mt-2 w-60 max-w-[calc(100vw-1.5rem)] rounded-2xl border border-black/10 bg-white p-2 shadow-lg"
		>
			<div class="mb-1.5 flex items-center justify-between border-b border-black/8 px-2.5 pb-2">
				<span class="text-[0.75rem] font-bold text-[#111827]">
					{t(locale, 'locale.selectLanguage')}
				</span>
				<span class="rounded-md bg-[#F2F2F7] px-1.5 py-0.5 text-[0.6875rem] font-semibold text-[#52525B]">
					IDR (Rp)
				</span>
			</div>

			<div class="space-y-1">
				<button
					type="button"
					role="menuitemradio"
					aria-checked={locale === 'id'}
					onclick={() => switchLocale('id')}
					class="interactive-transition flex min-h-[42px] w-full cursor-pointer items-center justify-between gap-2.5 rounded-xl px-2.5 py-2 text-left text-[0.8125rem] {locale ===
					'id'
						? 'bg-[#EFF6FF] font-semibold text-[#004C99]'
						: 'font-medium text-[#111827] hover:bg-[#F8FAFC]'}"
				>
					<span class="flex items-center gap-2.5">
						<svg
							viewBox="0 0 24 16"
							class="h-3.5 w-5 shrink-0 overflow-hidden rounded-[3px] border border-black/15"
							aria-hidden="true"
						>
							<rect width="24" height="8" fill="#CE1126" />
							<rect y="8" width="24" height="8" fill="#FFFFFF" />
						</svg>
						<span>{t(locale, 'locale.idName')}</span>
					</span>
					{#if locale === 'id'}
						<Check class="h-4 w-4 shrink-0 text-[#0066CC]" aria-hidden="true" />
					{/if}
				</button>

				<button
					type="button"
					role="menuitemradio"
					aria-checked={locale === 'en'}
					onclick={() => switchLocale('en')}
					class="interactive-transition flex min-h-[42px] w-full cursor-pointer items-center justify-between gap-2.5 rounded-xl px-2.5 py-2 text-left text-[0.8125rem] {locale ===
					'en'
						? 'bg-[#EFF6FF] font-semibold text-[#004C99]'
						: 'font-medium text-[#111827] hover:bg-[#F8FAFC]'}"
				>
					<span class="flex items-center gap-2.5">
						<svg
							viewBox="0 0 24 16"
							class="h-3.5 w-5 shrink-0 overflow-hidden rounded-[3px] border border-black/15"
							aria-hidden="true"
						>
							<rect width="24" height="16" fill="#012169" />
							<path d="M0 0L24 16M24 0L0 16" stroke="#FFFFFF" stroke-width="3" />
							<path d="M0 0L24 16M24 0L0 16" stroke="#C8102E" stroke-width="1.4" />
							<path d="M12 0V16M0 8H24" stroke="#FFFFFF" stroke-width="5" />
							<path d="M12 0V16M0 8H24" stroke="#C8102E" stroke-width="2.6" />
						</svg>
						<span>{t(locale, 'locale.enName')}</span>
					</span>
					{#if locale === 'en'}
						<Check class="h-4 w-4 shrink-0 text-[#0066CC]" aria-hidden="true" />
					{/if}
				</button>
			</div>

			<p class="mt-1.5 border-t border-black/8 px-2.5 pt-2 text-[0.6875rem] text-[#52525B]">
				{t(locale, 'locale.currencyNote')}
			</p>
		</div>
	{/if}
</div>

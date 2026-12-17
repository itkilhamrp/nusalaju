<!-- Copyright (C) 2026 Transport Reservation Contributors -->
<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->

<script lang="ts">
	import { Eye, EyeOff } from '@lucide/svelte';
	import type { Locale } from '#lib/domain/types.ts';
	import { t } from '#lib/i18n/index.ts';

	interface Props {
		id: string;
		name: string;
		label: string;
		locale: Locale;
		value?: string;
		required?: boolean;
		minlength?: number;
		maxlength?: number;
		autocomplete?: AutoFill;
		placeholder?: string;
		hint?: string;
		error?: string;
	}

	let {
		id,
		name,
		label,
		locale,
		value = $bindable(''),
		required = true,
		minlength,
		maxlength = 128,
		autocomplete,
		placeholder = '',
		hint = '',
		error = ''
	}: Props = $props();

	let visible = $state(false);
</script>

<div>
	<label for={id} class="mb-1.5 block text-[0.8125rem] font-semibold text-[#374151]">
		{label}
	</label>
	<div class="relative">
		<input
			{id}
			{name}
			type={visible ? 'text' : 'password'}
			bind:value
			{required}
			{minlength}
			{maxlength}
			{autocomplete}
			{placeholder}
			aria-invalid={error ? 'true' : undefined}
			aria-describedby={error ? `${id}-error` : hint ? `${id}-hint` : undefined}
			class="min-h-[44px] w-full rounded-xl border bg-white pr-12 pl-3.5 text-[0.9375rem] text-[#111827] {error
				? 'border-rose-500 focus:border-rose-600'
				: 'border-black/18 focus:border-brand-primary'}"
		/>
		<button
			type="button"
			onclick={() => (visible = !visible)}
			aria-label={visible ? t(locale, 'auth.hidePassword') : t(locale, 'auth.showPassword')}
			class="absolute top-1/2 right-1 flex h-[40px] w-[40px] -translate-y-1/2 items-center justify-center rounded-lg text-[#52525B] hover:bg-black/5 hover:text-[#111827]"
		>
			{#if visible}
				<EyeOff class="h-4 w-4" aria-hidden="true" />
			{:else}
				<Eye class="h-4 w-4" aria-hidden="true" />
			{/if}
		</button>
	</div>
	{#if error}
		<p id={`${id}-error`} role="alert" class="mt-1 text-[0.8125rem] font-medium text-rose-700">
			{error}
		</p>
	{:else if hint}
		<p id={`${id}-hint`} class="mt-1 text-[0.8125rem] text-[#52525B]">
			{hint}
		</p>
	{/if}
</div>

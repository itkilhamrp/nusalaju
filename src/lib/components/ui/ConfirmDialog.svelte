<!-- Copyright (C) 2026 Transport Reservation Contributors -->
<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->

<script lang="ts">
	import { Dialog, DialogButton } from 'konsta/svelte';
	import type { Locale } from '#lib/domain/types.ts';
	import { t } from '#lib/i18n/index.ts';

	interface Props {
		opened: boolean;
		title: string;
		message: string;
		locale?: Locale;
		confirmLabel?: string;
		cancelLabel?: string;
		tone?: 'primary' | 'danger';
		onConfirm: () => void;
		onCancel: () => void;
	}

	let {
		opened,
		title: dialogTitle,
		message,
		locale = 'id',
		confirmLabel,
		cancelLabel,
		tone = 'primary',
		onConfirm,
		onCancel
	}: Props = $props();
</script>

<Dialog {opened} onBackdropClick={onCancel}>
	{#snippet title()}
		{dialogTitle}
	{/snippet}
	<p class="text-[0.9375rem] text-[#374151]">{message}</p>
	{#snippet buttons()}
		<DialogButton onClick={onCancel}>{cancelLabel ?? t(locale, 'common.cancel')}</DialogButton>
		<DialogButton
			strong={true}
			class={tone === 'danger' ? '!text-red-700' : ''}
			onClick={onConfirm}
		>
			{confirmLabel ?? t(locale, 'common.confirm')}
		</DialogButton>
	{/snippet}
</Dialog>

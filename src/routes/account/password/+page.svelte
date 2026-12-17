<!-- Copyright (C) 2026 Transport Reservation Contributors -->
<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->

<script lang="ts">
	import { enhance } from '$app/forms';
	import { Button } from 'konsta/svelte';
	import { AlertCircle, CheckCircle2, ShieldAlert } from '@lucide/svelte';
	import { t } from '#lib/i18n/index.ts';
	import AccountShell from '#lib/components/account/AccountShell.svelte';
	import PasswordInput from '#lib/components/ui/PasswordInput.svelte';

	let { data, form } = $props();
	let submitting = $state(false);
	let currentPassword = $state('');
	let newPassword = $state('');
	let confirmPassword = $state('');

	const tooShort = $derived(newPassword.length > 0 && newPassword.length < 8);
	const sameAsCurrent = $derived(
		newPassword.length >= 8 && currentPassword.length > 0 && newPassword === currentPassword
	);
	const mismatch = $derived(confirmPassword.length > 0 && newPassword !== confirmPassword);
	const matches = $derived(
		newPassword.length >= 8 && confirmPassword.length > 0 && newPassword === confirmPassword
	);
	const canSubmit = $derived(
		!submitting &&
			currentPassword.length > 0 &&
			newPassword.length >= 8 &&
			confirmPassword.length >= 8 &&
			newPassword === confirmPassword &&
			newPassword !== currentPassword
	);
</script>

<svelte:head>
	<title>{t(data.locale, 'account.tabSecurity')} — {t(data.locale, 'app.name')}</title>
</svelte:head>

<AccountShell user={data.profile} locale={data.locale} activeTab="password">
	<div class="rounded-2xl border border-black/10 bg-white p-6 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
		<div class="mb-5 border-b border-black/8 pb-4">
			<h1 class="text-[1.25rem] font-bold tracking-tight text-[#111827]">
				{t(data.locale, 'account.passwordHeading')}
			</h1>
			<p class="mt-1 text-[0.875rem] text-[#52525B]">
				{t(data.locale, 'account.passwordSubtitle')}
			</p>
		</div>

		{#if form?.errorCode}
			<div
				role="alert"
				class="mb-4 flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-[0.875rem] text-rose-800"
			>
				<AlertCircle class="h-4 w-4 shrink-0" aria-hidden="true" />
				<span>{t(data.locale, `error.${form.errorCode}`)}</span>
			</div>
		{/if}

		<form
			method="POST"
			use:enhance={() => {
				submitting = true;
				return async ({ update }) => {
					submitting = false;
					await update();
				};
			}}
			class="space-y-4"
		>
			<PasswordInput
				id="currentPassword"
				name="currentPassword"
				label={t(data.locale, 'account.currentPassword')}
				locale={data.locale}
				bind:value={currentPassword}
				autocomplete="current-password"
			/>

			<PasswordInput
				id="newPassword"
				name="newPassword"
				label={t(data.locale, 'account.newPassword')}
				locale={data.locale}
				bind:value={newPassword}
				minlength={8}
				autocomplete="new-password"
				hint={t(data.locale, 'auth.passwordMinHint')}
				error={tooShort
					? t(data.locale, 'auth.passwordMinHint')
					: sameAsCurrent
						? t(data.locale, 'error.PASSWORD_SAME_AS_CURRENT')
						: ''}
			/>

			<PasswordInput
				id="confirmPassword"
				name="confirmPassword"
				label={t(data.locale, 'account.confirmNewPassword')}
				locale={data.locale}
				bind:value={confirmPassword}
				minlength={8}
				autocomplete="new-password"
				error={mismatch ? t(data.locale, 'error.PASSWORD_MISMATCH') : ''}
			/>

			{#if matches}
				<p
					role="status"
					aria-live="polite"
					class="flex items-center gap-1.5 text-[0.8125rem] font-medium text-emerald-800"
				>
					<CheckCircle2 class="h-4 w-4 shrink-0" aria-hidden="true" />
					<span>{t(data.locale, 'account.passwordsMatch')}</span>
				</p>
			{/if}

			<div class="flex items-start gap-2.5 rounded-xl bg-[#F2F2F7] p-3.5 text-[0.8125rem] text-[#52525B]">
				<ShieldAlert class="mt-0.5 h-4 w-4 shrink-0 text-brand-primary" aria-hidden="true" />
				<span>{t(data.locale, 'account.sessionLogoutNotice')}</span>
			</div>

			<div class="pt-1">
				<Button
					type="submit"
					large
					disabled={!canSubmit}
					class="!h-auto min-h-[44px] w-full gap-2 py-2.5 sm:w-auto sm:px-8"
				>
					{submitting ? t(data.locale, 'common.loading') : t(data.locale, 'account.savePassword')}
				</Button>
			</div>
		</form>
	</div>
</AccountShell>

<!-- Copyright (C) 2026 Transport Reservation Contributors -->
<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->

<script lang="ts">
	import { enhance } from '$app/forms';
	import { Block, Button } from 'konsta/svelte';
	import { AlertCircle, CheckCircle2, UserPlus } from '@lucide/svelte';
	import { t } from '#lib/i18n/index.ts';
	import PasswordInput from '#lib/components/ui/PasswordInput.svelte';
	import PhoneInput from '#lib/components/ui/PhoneInput.svelte';

	let { data, form } = $props();
	let submitting = $state(false);
	let password = $state('');
	let confirmPassword = $state('');

	const mismatch = $derived(confirmPassword.length > 0 && password !== confirmPassword);
	const matches = $derived(password.length >= 8 && confirmPassword.length > 0 && password === confirmPassword);
	const canSubmit = $derived(!submitting && (!confirmPassword || password === confirmPassword));
</script>

<svelte:head>
	<title>{t(data.locale, 'auth.registerTitle')} — {t(data.locale, 'app.name')}</title>
</svelte:head>

<div class="mx-auto max-w-md py-6">
	<Block class="!my-0">
		<div class="rounded-2xl border border-black/10 bg-white p-6 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
			<div class="mb-5 flex items-center gap-3">
				<div class="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-primary/10 text-brand-primary">
					<UserPlus class="h-5 w-5" aria-hidden="true" />
				</div>
				<div>
					<h1 class="text-[1.25rem] font-bold tracking-tight text-[#111827]">
						{t(data.locale, 'auth.registerTitle')}
					</h1>
					<p class="text-[0.8125rem] text-[#52525B]">
						{t(data.locale, 'auth.registerSubtitle')}
					</p>
				</div>
			</div>

			{#if form?.errorCode}
				<div
					role="alert"
					class="mb-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-[0.875rem] text-rose-800"
				>
					<AlertCircle class="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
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
				<input type="hidden" name="redirectTo" value={data.redirectTo} />

				<div>
					<label for="name" class="mb-1.5 block text-[0.8125rem] font-semibold text-[#374151]">
						{t(data.locale, 'auth.fullName')}
					</label>
					<input
						id="name"
						name="name"
						type="text"
						required
						minlength={2}
						maxlength={100}
						autocomplete="name"
						class="min-h-[44px] w-full rounded-xl border border-black/18 bg-white px-3.5 text-[0.9375rem] text-[#111827] focus:border-brand-primary"
					/>
				</div>

				<div>
					<label for="email" class="mb-1.5 block text-[0.8125rem] font-semibold text-[#374151]">
						{t(data.locale, 'auth.email')}
					</label>
					<input
						id="email"
						name="email"
						type="email"
						required
						autocomplete="email"
						placeholder="nama@contoh.id"
						class="min-h-[44px] w-full rounded-xl border border-black/18 bg-white px-3.5 text-[0.9375rem] text-[#111827] focus:border-brand-primary"
					/>
				</div>

				<div>
					<label for="phone" class="mb-1.5 block text-[0.8125rem] font-semibold text-[#374151]">
						{t(data.locale, 'auth.phone')}
					</label>
					<PhoneInput
						id="phone"
						name="phone"
						locale={data.locale}
						placeholder="081234567890"
						class="min-h-[44px] w-full rounded-xl border border-black/18 bg-white px-3.5 text-[0.9375rem] text-[#111827]"
					/>
				</div>

				<PasswordInput
					id="password"
					name="password"
					label={t(data.locale, 'auth.password')}
					locale={data.locale}
					bind:value={password}
					minlength={8}
					autocomplete="new-password"
					hint={t(data.locale, 'auth.passwordMinHint')}
				/>

				<PasswordInput
					id="confirmPassword"
					name="confirmPassword"
					label={t(data.locale, 'auth.confirmPassword')}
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

				<Button type="submit" large disabled={!canSubmit} class="!h-auto min-h-[44px] w-full gap-2 py-2.5">
					{submitting ? t(data.locale, 'common.loading') : t(data.locale, 'auth.registerButton')}
				</Button>
			</form>

			<p class="mt-5 text-center text-[0.875rem] text-[#52525B]">
				{t(data.locale, 'auth.haveAccount')}
				<a
					href={`/login?redirectTo=${encodeURIComponent(data.redirectTo)}`}
					class="font-semibold text-brand-primary no-underline hover:underline"
				>
					{t(data.locale, 'nav.login')}
				</a>
			</p>
		</div>
	</Block>
</div>

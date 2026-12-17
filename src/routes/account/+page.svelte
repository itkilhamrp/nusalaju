<!-- Copyright (C) 2026 Transport Reservation Contributors -->
<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->

<script lang="ts">
	import { enhance } from '$app/forms';
	import { Button } from 'konsta/svelte';
	import { AlertCircle, CheckCircle2, Mail, Shield } from '@lucide/svelte';
	import { t } from '#lib/i18n/index.ts';
	import PhoneInput from '#lib/components/ui/PhoneInput.svelte';
	import AccountShell from '#lib/components/account/AccountShell.svelte';

	let { data, form } = $props();
	let submitting = $state(false);
</script>

<svelte:head>
	<title>{t(data.locale, 'account.tabProfile')} — {t(data.locale, 'app.name')}</title>
</svelte:head>

<AccountShell user={data.profile} locale={data.locale} activeTab="profile">
	<div class="rounded-2xl border border-black/10 bg-white p-6 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
		<div class="mb-5 border-b border-black/8 pb-4">
			<h1 class="text-[1.25rem] font-bold tracking-tight text-[#111827]">
				{t(data.locale, 'account.profileHeading')}
			</h1>
			<p class="mt-1 text-[0.875rem] text-[#52525B]">
				{t(data.locale, 'account.profileSubtitle')}
			</p>
		</div>

		{#if form?.success}
			<div
				role="status"
				class="mb-4 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-[0.875rem] text-emerald-800"
			>
				<CheckCircle2 class="h-4 w-4 shrink-0" aria-hidden="true" />
				<span>{t(data.locale, 'account.profileUpdated')}</span>
			</div>
		{/if}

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
					await update({ reset: false });
				};
			}}
			class="space-y-4"
		>
			<div>
				<span class="mb-1.5 block text-[0.8125rem] font-semibold text-[#374151]">
					{t(data.locale, 'auth.email')}
				</span>
				<div class="flex min-h-[44px] items-center gap-2 rounded-xl border border-black/10 bg-[#F2F2F7] px-3.5 text-[0.9375rem] text-[#52525B]">
					<Mail class="h-4 w-4 shrink-0 text-[#52525B]" aria-hidden="true" />
					<span class="truncate">{data.profile.email}</span>
				</div>
			</div>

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
					value={data.profile.fullName}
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
					value={data.profile.phone}
					locale={data.locale}
					class="min-h-[44px] w-full rounded-xl border border-black/18 bg-white px-3.5 text-[0.9375rem] text-[#111827]"
				/>
			</div>

			<div class="pt-1">
				<Button type="submit" large disabled={submitting} class="!h-auto min-h-[44px] w-full gap-2 py-2.5 sm:w-auto sm:px-8">
					{submitting ? t(data.locale, 'common.loading') : t(data.locale, 'common.save')}
				</Button>
			</div>
		</form>

		<div class="mt-6 flex items-start gap-2.5 rounded-xl bg-[#F2F2F7] p-3.5 text-[0.8125rem] text-[#52525B]">
			<Shield class="mt-0.5 h-4 w-4 shrink-0 text-brand-primary" aria-hidden="true" />
			<p>
				{t(data.locale, 'account.securityTip')}
				<a href="/account/password" class="font-semibold text-brand-primary no-underline hover:underline">
					{t(data.locale, 'account.tabSecurity')} →
				</a>
			</p>
		</div>
	</div>
</AccountShell>

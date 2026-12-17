<!-- Copyright (C) 2026 Transport Reservation Contributors -->
<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->

<script lang="ts">
	import { enhance } from '$app/forms';
	import { Block, Button } from 'konsta/svelte';
	import { AlertCircle, BookOpen, CheckCircle2, LogIn } from '@lucide/svelte';
	import { t } from '#lib/i18n/index.ts';
	import PasswordInput from '#lib/components/ui/PasswordInput.svelte';

	let { data, form } = $props();
	let submitting = $state(false);
</script>

<svelte:head>
	<title>{t(data.locale, 'auth.loginTitle')} — {t(data.locale, 'app.name')}</title>
</svelte:head>

<div class="mx-auto max-w-md py-6">
	<Block class="!my-0 space-y-4">
		<div class="rounded-2xl border border-black/10 bg-white p-6 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
			<div class="mb-5 flex items-center gap-3">
				<div class="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-primary/10 text-brand-primary">
					<LogIn class="h-5 w-5" aria-hidden="true" />
				</div>
				<div>
					<h1 class="text-[1.25rem] font-bold tracking-tight text-[#111827]">
						{t(data.locale, 'auth.loginTitle')}
					</h1>
					<p class="text-[0.8125rem] text-[#52525B]">
						{t(data.locale, 'auth.loginSubtitle')}
					</p>
				</div>
			</div>

			{#if data.passwordChanged}
				<div
					role="status"
					class="mb-4 flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-[0.875rem] text-emerald-800"
				>
					<CheckCircle2 class="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
					<span>{t(data.locale, 'auth.passwordChangedBanner')}</span>
				</div>
			{/if}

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
					<label for="email" class="mb-1.5 block text-[0.8125rem] font-semibold text-[#374151]">
						{t(data.locale, 'auth.email')}
					</label>
					<input
						id="email"
						name="email"
						type="email"
						required
						autocomplete="username"
						placeholder="nama@contoh.id"
						class="min-h-[44px] w-full rounded-xl border border-black/18 bg-white px-3.5 text-[0.9375rem] text-[#111827] focus:border-brand-primary"
					/>
				</div>

				<PasswordInput
					id="password"
					name="password"
					label={t(data.locale, 'auth.password')}
					locale={data.locale}
					autocomplete="current-password"
				/>

				<Button type="submit" large disabled={submitting} class="!h-auto min-h-[44px] w-full gap-2 py-2.5">
					{submitting ? t(data.locale, 'common.loading') : t(data.locale, 'auth.loginButton')}
				</Button>
			</form>

			<p class="mt-5 text-center text-[0.875rem] text-[#52525B]">
				{t(data.locale, 'auth.noAccount')}
				<a
					href={`/register?redirectTo=${encodeURIComponent(data.redirectTo)}`}
					class="font-semibold text-brand-primary no-underline hover:underline"
				>
					{t(data.locale, 'nav.register')}
				</a>
			</p>
		</div>

		{#if data.isDemoMode}
			<details class="rounded-2xl border border-black/10 bg-white p-4 text-[0.8125rem] text-[#52525B]">
				<summary class="cursor-pointer font-semibold text-[#111827]">
					{t(data.locale, 'auth.demoInfoTitle')}
				</summary>
				<div class="mt-3 space-y-2 leading-relaxed">
					<p>{t(data.locale, 'auth.demoInfoBody')}</p>
					<div class="space-y-1 rounded-xl bg-[#F2F2F7] p-3 font-mono text-[0.75rem] text-[#111827]">
						<div>Customer: customer@demo.test / demo12345</div>
						<div>Staff: staff@demo.test / demo12345</div>
						<div>Admin: admin@demo.test / demo12345</div>
						<div>Super Admin: superadmin@demo.test / demo12345</div>
					</div>
					<a
						href="/guide"
						class="inline-flex items-center gap-1.5 font-semibold text-brand-primary no-underline hover:underline"
					>
						<BookOpen class="h-3.5 w-3.5" aria-hidden="true" />
						{t(data.locale, 'nav.guide')}
					</a>
				</div>
			</details>
		{/if}
	</Block>
</div>

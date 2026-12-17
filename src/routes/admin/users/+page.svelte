<!-- Copyright (C) 2026 Transport Reservation Contributors -->
<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->

<script lang="ts">
	import { enhance } from '$app/forms';
	import { Button } from 'konsta/svelte';
	import { AlertCircle, KeyRound, Plus, Search, UserPlus, X } from '@lucide/svelte';
	import { t } from '#lib/i18n/index.ts';
	import type { UserRole } from '#lib/domain/types.ts';
	import AdminShell from '#lib/components/admin/AdminShell.svelte';
	import AdminToast from '#lib/components/admin/AdminToast.svelte';
	import PasswordInput from '#lib/components/ui/PasswordInput.svelte';
	import PhoneInput from '#lib/components/ui/PhoneInput.svelte';
	import Pagination from '#lib/components/ui/Pagination.svelte';

	let { data, form } = $props();

	let showCreateForm = $state(false);
	let newPasswordCreate = $state('');
	let confirmPasswordCreate = $state('');
	let searchQuery = $state('');
	let roleFilter = $state<'' | UserRole>('');
	let resetUserId = $state<string | null>(null);
	let resetNewPassword = $state('');
	let resetConfirmPassword = $state('');
	let pendingUserId = $state<string | null>(null);
	let toastState = $state<{ message: string; tone: 'success' | 'error' } | null>(null);

	const currentPageQuery = $derived(data.usersPage.page > 1 ? `&page=${data.usersPage.page}` : '');

	const createMismatch = $derived(
		confirmPasswordCreate.length > 0 && newPasswordCreate !== confirmPasswordCreate
	);
	const resetMismatch = $derived(
		resetConfirmPassword.length > 0 && resetNewPassword !== resetConfirmPassword
	);

	function roleLabel(role: UserRole): string {
		if (role === 'admin') return 'Administrator';
		if (role === 'staff') return data.locale === 'id' ? 'Petugas Loket' : 'Counter Staff';
		return data.locale === 'id' ? 'Pelanggan' : 'Customer';
	}

	const filteredUsers = $derived.by(() => {
		const q = searchQuery.trim().toLowerCase();
		return data.usersPage.items.filter((u) => {
			if (roleFilter && u.role !== roleFilter) return false;
			if (!q) return true;
			return (
				u.fullName.toLowerCase().includes(q) ||
				u.email.toLowerCase().includes(q) ||
				u.phone.toLowerCase().includes(q)
			);
		});
	});
</script>

<svelte:head>
	<title>{data.locale === 'id' ? 'Pengguna & Peran' : 'Users & Roles'} — {t(data.locale, 'app.name')}</title>
</svelte:head>

<AdminShell
	locale={data.locale}
	activePath="/admin/users"
	title={data.locale === 'id' ? 'Manajemen Pengguna & Peran' : 'User & Role Management'}
	subtitle={data.locale === 'id'
		? 'Tambahkan akun petugas/admin, ubah hak akses peran, aktif/nonaktifkan akun, atau reset kata sandi dengan konfirmasi ganda.'
		: 'Create staff/admin accounts, manage role permissions, toggle account status, or reset passwords with retype confirmation.'}
>
	{#snippet headerAction()}
		<button
			type="button"
			onclick={() => (showCreateForm = !showCreateForm)}
			class="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold transition-colors {showCreateForm
				? 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
				: 'bg-[#0066CC] text-white hover:bg-[#0052A3]'}"
		>
			{#if showCreateForm}
				<X class="h-4 w-4" aria-hidden="true" />
				<span>{data.locale === 'id' ? 'Tutup Form' : 'Close Form'}</span>
			{:else}
				<Plus class="h-4 w-4" aria-hidden="true" />
				<span>{data.locale === 'id' ? 'Tambah Pengguna' : 'Create User'}</span>
			{/if}
		</button>
	{/snippet}

	{#if form?.errorCode}
		<div role="alert" class="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
			<AlertCircle class="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
			<span>{t(data.locale, `error.${form.errorCode}`)}</span>
		</div>
	{/if}

	<!-- Form Tambah Pengguna (Collapsible) -->
	{#if showCreateForm}
		<form
			method="POST"
			action={`?/create${currentPageQuery}`}
			use:enhance={() => {
				return async ({ result, update }) => {
					if (result.type === 'success') {
						newPasswordCreate = '';
						confirmPasswordCreate = '';
						showCreateForm = false;
						toastState = {
							message:
								data.locale === 'id'
									? 'Pengguna baru berhasil ditambahkan.'
									: 'New user created successfully.',
							tone: 'success'
						};
						await update({ reset: true });
					} else {
						showCreateForm = true;
						await update({ reset: false });
					}
				};
			}}
			class="rounded-2xl border border-[#0066CC]/25 bg-white p-5 shadow-xs space-y-4"
		>
			<h2 class="text-base font-bold text-slate-900">
				{data.locale === 'id' ? 'Tambah Pengguna Baru' : 'Create New User'}
			</h2>

			<div class="grid gap-3 sm:grid-cols-12">
				<div class="sm:col-span-4">
					<label for="u-name" class="mb-1 block text-xs font-semibold text-slate-700">
						{t(data.locale, 'auth.fullName')}
					</label>
					<input id="u-name" name="name" type="text" required minlength={2} placeholder="Budi Santoso" class="min-h-[44px] w-full rounded-xl border border-slate-300 px-3 text-sm" />
				</div>

				<div class="sm:col-span-4">
					<label for="u-email" class="mb-1 block text-xs font-semibold text-slate-700">Email</label>
					<input id="u-email" name="email" type="email" required placeholder="petugas@operator.id" class="min-h-[44px] w-full rounded-xl border border-slate-300 px-3 text-sm" />
				</div>

				<div class="sm:col-span-4">
					<label for="u-phone" class="mb-1 block text-xs font-semibold text-slate-700">
						{t(data.locale, 'auth.phone')}
					</label>
					<PhoneInput id="u-phone" name="phone" locale={data.locale} placeholder="081234567890" class="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm" />
				</div>

				<div class="sm:col-span-4">
					<PasswordInput
						id="u-password"
						name="password"
						label={data.locale === 'id' ? 'Kata Sandi Sementara (min. 8)' : 'Temporary Password (min 8)'}
						locale={data.locale}
						required
						minlength={8}
						autocomplete="new-password"
						bind:value={newPasswordCreate}
					/>
				</div>

				<div class="sm:col-span-4">
					<PasswordInput
						id="u-confirm"
						name="confirmPassword"
						label={t(data.locale, 'auth.confirmPassword')}
						locale={data.locale}
						required
						minlength={8}
						autocomplete="new-password"
						bind:value={confirmPasswordCreate}
						error={createMismatch ? t(data.locale, 'error.PASSWORD_MISMATCH') : ''}
					/>
				</div>

				<div class="sm:col-span-4">
					<label for="u-role" class="mb-1 block text-xs font-semibold text-slate-700">
						{data.locale === 'id' ? 'Peran Akses' : 'Access Role'}
					</label>
					<select id="u-role" name="role" class="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm">
						<option value="staff">{roleLabel('staff')}</option>
						<option value="admin">{roleLabel('admin')}</option>
						<option value="customer">{roleLabel('customer')}</option>
					</select>
				</div>
			</div>

			<Button type="submit" disabled={createMismatch} class="!h-auto min-h-[44px] w-full gap-1.5 py-2.5 sm:w-auto">
				<UserPlus class="h-4 w-4 shrink-0" aria-hidden="true" />
				<span>{data.locale === 'id' ? 'Simpan Pengguna' : 'Save User'}</span>
			</Button>
		</form>
	{/if}

	<!-- Daftar Pengguna -->
	<section class="rounded-2xl border border-slate-200 bg-white shadow-xs">
		<div class="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-4">
			<h2 class="text-base font-bold text-slate-900">
				{data.locale === 'id' ? `Daftar Pengguna (${filteredUsers.length})` : `Users (${filteredUsers.length})`}
			</h2>
			<div class="flex flex-wrap items-center gap-2">
				<div class="relative w-full sm:w-56">
					<Search class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" aria-hidden="true" />
					<input
						type="search"
						bind:value={searchQuery}
						placeholder={data.locale === 'id' ? 'Cari nama, email, HP...' : 'Search name, email, phone...'}
						class="min-h-[40px] w-full rounded-xl border border-slate-300 pl-9 pr-3 text-xs focus:border-[#0066CC] focus:outline-none"
					/>
				</div>
				<select
					bind:value={roleFilter}
					aria-label={data.locale === 'id' ? 'Filter peran' : 'Filter role'}
					class="min-h-[40px] rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700"
				>
					<option value="">{data.locale === 'id' ? 'Semua Peran' : 'All Roles'}</option>
					<option value="admin">{roleLabel('admin')}</option>
					<option value="staff">{roleLabel('staff')}</option>
					<option value="customer">{roleLabel('customer')}</option>
				</select>
			</div>
		</div>

		<div class="divide-y divide-slate-100">
			{#each filteredUsers as u (u.id)}
				{@const isSelf = data.user?.id === u.id}
				<div class="p-4 space-y-3">
					<div class="flex flex-wrap items-center justify-between gap-3">
						<div>
							<div class="flex flex-wrap items-center gap-2">
								<p class="text-sm font-bold text-slate-900">{u.fullName}</p>
								<span class="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
									{roleLabel(u.role)}
								</span>
								{#if isSelf}
									<span class="rounded-full bg-[#0066CC]/10 px-2 py-0.5 text-[11px] font-semibold text-[#0066CC]">
										{data.locale === 'id' ? 'Akun Anda' : 'You'}
									</span>
								{/if}
							</div>
							<p class="text-xs text-slate-600">{u.email} · {u.phone}</p>
						</div>

						<div class="flex flex-wrap items-center gap-2">
							<!-- Form Ubah Peran -->
							<form
								method="POST"
								action={`?/update${currentPageQuery}`}
								use:enhance={() => {
									pendingUserId = u.id;
									return async ({ result, update }) => {
										pendingUserId = null;
										if (result.type === 'success') {
											toastState = {
												message:
													data.locale === 'id'
														? `Peran ${u.fullName} berhasil diperbarui.`
														: `Role for ${u.fullName} updated.`,
												tone: 'success'
											};
										}
										await update({ reset: false });
									};
								}}
								class="flex items-center gap-1.5"
							>
								<input type="hidden" name="userId" value={u.id} />
								<input type="hidden" name="isActive" value={String(u.isActive)} />
								<select
									name="role"
									disabled={isSelf}
									aria-label={data.locale === 'id' ? `Peran ${u.fullName}` : `Role for ${u.fullName}`}
									class="min-h-[36px] rounded-xl border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-700 disabled:bg-slate-100 disabled:text-slate-500"
								>
									<option value="customer" selected={u.role === 'customer'}>{roleLabel('customer')}</option>
									<option value="staff" selected={u.role === 'staff'}>{roleLabel('staff')}</option>
									<option value="admin" selected={u.role === 'admin'}>{roleLabel('admin')}</option>
								</select>
								{#if !isSelf}
									<button
										type="submit"
										disabled={pendingUserId === u.id}
										class="min-h-[36px] rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50"
									>
										{t(data.locale, 'common.save')}
									</button>
								{/if}
							</form>

							<!-- Toggle Aktif/Nonaktif -->
							<form
								method="POST"
								action={`?/update${currentPageQuery}`}
								use:enhance={() => {
									pendingUserId = u.id;
									return async ({ result, update }) => {
										pendingUserId = null;
										if (result.type === 'success') {
											toastState = {
												message:
													data.locale === 'id'
														? `Akun ${u.fullName} sekarang ${!u.isActive ? 'Aktif' : 'Nonaktif'}.`
														: `Account ${u.fullName} is now ${!u.isActive ? 'Active' : 'Inactive'}.`,
												tone: 'success'
											};
										}
										await update({ reset: false });
									};
								}}
							>
								<input type="hidden" name="userId" value={u.id} />
								<input type="hidden" name="role" value={u.role} />
								<input type="hidden" name="isActive" value={String(!u.isActive)} />
								<button
									type="submit"
									disabled={isSelf || pendingUserId === u.id}
									class="min-h-[36px] rounded-full px-3 text-xs font-semibold transition-colors disabled:opacity-50 {u.isActive
										? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
										: 'bg-slate-100 text-slate-600 hover:bg-slate-200'}"
								>
									{u.isActive ? (data.locale === 'id' ? 'Aktif' : 'Active') : (data.locale === 'id' ? 'Nonaktif' : 'Inactive')}
								</button>
							</form>

							<!-- Toggle Panel Reset Sandi -->
							<button
								type="button"
								onclick={() => {
									if (resetUserId === u.id) {
										resetUserId = null;
									} else {
										resetUserId = u.id;
										resetNewPassword = '';
										resetConfirmPassword = '';
									}
								}}
								class="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100"
							>
								{#if resetUserId === u.id}
									<X class="h-3.5 w-3.5" aria-hidden="true" />
									<span>{t(data.locale, 'common.cancel')}</span>
								{:else}
									<KeyRound class="h-3.5 w-3.5 text-[#0066CC]" aria-hidden="true" />
									<span>{data.locale === 'id' ? 'Reset Sandi' : 'Reset Password'}</span>
								{/if}
							</button>
						</div>
					</div>

					{#if resetUserId === u.id}
						<form
							method="POST"
							action={`?/resetPassword${currentPageQuery}`}
							use:enhance={() => {
								pendingUserId = u.id;
								return async ({ result, update }) => {
									pendingUserId = null;
									if (result.type === 'success') {
										resetUserId = null;
										resetNewPassword = '';
										resetConfirmPassword = '';
										toastState = {
											message:
												data.locale === 'id'
													? `Kata sandi ${u.fullName} berhasil direset (sesi lama dicabut).`
													: `Password for ${u.fullName} reset (previous sessions revoked).`,
											tone: 'success'
										};
									}
									await update({ reset: false });
								};
							}}
							class="grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-12"
						>
							<input type="hidden" name="userId" value={u.id} />
							<div class="sm:col-span-5">
								<PasswordInput
									id={`reset-pw-${u.id}`}
									name="newPassword"
									label={data.locale === 'id' ? 'Kata Sandi Baru (min. 8)' : 'New Password (min 8)'}
									locale={data.locale}
									required
									minlength={8}
									autocomplete="new-password"
									bind:value={resetNewPassword}
								/>
							</div>
							<div class="sm:col-span-5">
								<PasswordInput
									id={`reset-confirm-${u.id}`}
									name="confirmPassword"
									label={t(data.locale, 'auth.confirmPassword')}
									locale={data.locale}
									required
									minlength={8}
									autocomplete="new-password"
									bind:value={resetConfirmPassword}
									error={resetMismatch ? t(data.locale, 'error.PASSWORD_MISMATCH') : ''}
								/>
							</div>
							<div class="flex items-end sm:col-span-2">
								<Button type="submit" disabled={resetMismatch || pendingUserId === u.id} class="!h-auto min-h-[44px] w-full py-2 text-xs">
									{data.locale === 'id' ? 'Simpan' : 'Reset'}
								</Button>
							</div>
						</form>
					{/if}
				</div>
			{/each}
		</div>
	</section>

	<Pagination page={data.usersPage.page} totalPages={data.usersPage.totalPages} basePath="/admin/users" query={{}} locale={data.locale} />
</AdminShell>

<AdminToast
	message={toastState?.message ?? null}
	tone={toastState?.tone ?? 'success'}
	onDismiss={() => (toastState = null)}
	closeLabel={t(data.locale, 'common.close')}
/>

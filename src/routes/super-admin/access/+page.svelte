<!-- Copyright (C) 2026 Transport Reservation Contributors -->
<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->

<script lang="ts">
	import { enhance } from '$app/forms';
	import {
		AlertCircle,
		CheckCircle2,
		KeyRound,
		LogOut,
		Search,
		ShieldCheck,
		UserPlus,
		Users
	} from '@lucide/svelte';
	import SuperAdminShell from '#lib/components/super-admin/SuperAdminShell.svelte';
	import { t } from '#lib/i18n/index.ts';

	let { data, form } = $props();
	let submitting = $state(false);
	let userQuery = $state('');
	let resetTargetId = $state<string | null>(null);

	const filteredUsers = $derived.by(() => {
		const q = userQuery.trim().toLowerCase();
		if (!q) return data.usersPage.items;
		return data.usersPage.items.filter(
			(u) =>
				u.fullName.toLowerCase().includes(q) ||
				u.email.toLowerCase().includes(q) ||
				u.role.toLowerCase().includes(q)
		);
	});

	function roleBadgeClass(role: string): string {
		if (role === 'super_admin') return 'bg-indigo-100 text-indigo-900';
		if (role === 'admin') return 'bg-sky-100 text-sky-900';
		if (role === 'staff') return 'bg-amber-100 text-amber-900';
		return 'bg-slate-100 text-slate-700';
	}
</script>

<svelte:head>
	<title>{t(data.locale, 'superAdmin.accessTitle')} — {t(data.locale, 'app.name')}</title>
</svelte:head>

<SuperAdminShell
	locale={data.locale}
	activePath="/super-admin/access"
	title={t(data.locale, 'superAdmin.accessTitle')}
	subtitle={t(data.locale, 'superAdmin.accessSubtitle')}
>
	{#if form && 'errorCode' in form && form.errorCode}
		<div
			role="alert"
			class="flex items-start gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
		>
			<AlertCircle class="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
			<span>{t(data.locale, `error.${form.errorCode}`)}</span>
		</div>
	{/if}

	{#if form && ('created' in form || 'updated' in form || 'passwordReset' in form || 'revoked' in form || 'userSessionsRevoked' in form || 'allOtherRevoked' in form)}
		<div
			role="status"
			class="flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900"
		>
			<CheckCircle2 class="h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
			<span>
				{#if 'created' in form}
					{data.locale === 'id' ? 'Akun baru berhasil dibuat dan dicatat ke audit log.' : 'New account created and recorded in audit log.'}
				{:else if 'updated' in form}
					{data.locale === 'id' ? 'Peran atau status akun berhasil diperbarui.' : 'Account role or status updated.'}
				{:else if 'passwordReset' in form}
					{data.locale === 'id' ? 'Kata sandi sementara berhasil diatur; seluruh sesi akun tersebut telah dicabut.' : 'Temporary password set; all existing sessions for that account have been revoked.'}
				{:else if 'allOtherRevoked' in form}
					{data.locale === 'id'
						? `Emergency Revoke selesai: ${form.revokedCount} sesi lain dicabut (sesi Anda tetap aktif).`
						: `Emergency Revoke completed: ${form.revokedCount} other sessions revoked (your session stayed active).`}
				{:else if 'userSessionsRevoked' in form}
					{data.locale === 'id' ? 'Seluruh sesi milik pengguna tersebut telah dicabut.' : 'All sessions for that user have been revoked.'}
				{:else}
					{data.locale === 'id' ? 'Sesi aktif berhasil dicabut secara global.' : 'Active session revoked globally.'}
				{/if}
			</span>
		</div>
	{/if}

	<!-- Create Privileged / Standard Account -->
	<section class="rounded-2xl border border-slate-200 bg-white p-5">
		<div class="flex flex-wrap items-center justify-between gap-2">
			<h2 class="flex items-center gap-2 text-base font-bold text-slate-900">
				<UserPlus class="h-4 w-4 text-[#0066CC]" aria-hidden="true" />
				{data.locale === 'id' ? 'Tambah Akun (Termasuk Super Admin / Admin)' : 'Create Account (Including Super Admin / Admin)'}
			</h2>
			<span class="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-800 tabular-nums">
				<ShieldCheck class="h-3.5 w-3.5" aria-hidden="true" />
				{data.activeSuperAdminCount} Super Admin {data.locale === 'id' ? 'aktif' : 'active'}
			</span>
		</div>

		<form
			method="POST"
			action="?/createUser"
			use:enhance={() => {
				submitting = true;
				return async ({ update }) => {
					submitting = false;
					await update();
				};
			}}
			class="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3"
		>
			<div>
				<label for="sa-create-name" class="mb-1 block text-xs font-semibold text-slate-700">
					{t(data.locale, 'auth.fullName')}
				</label>
				<input
					id="sa-create-name"
					name="name"
					type="text"
					required
					class="min-h-[40px] w-full rounded-xl border border-slate-300 px-3 text-sm text-slate-900 focus:border-[#0066CC]"
				/>
			</div>
			<div>
				<label for="sa-create-email" class="mb-1 block text-xs font-semibold text-slate-700">
					{t(data.locale, 'auth.email')}
				</label>
				<input
					id="sa-create-email"
					name="email"
					type="email"
					required
					class="min-h-[40px] w-full rounded-xl border border-slate-300 px-3 text-sm text-slate-900 focus:border-[#0066CC]"
				/>
			</div>
			<div>
				<label for="sa-create-phone" class="mb-1 block text-xs font-semibold text-slate-700">
					{t(data.locale, 'auth.phone')}
				</label>
				<input
					id="sa-create-phone"
					name="phone"
					type="tel"
					inputmode="numeric"
					required
					placeholder="08123456789"
					oninput={(e) => {
						const el = e.currentTarget;
						el.value = el.value.replace(/[^0-9]/g, '');
					}}
					class="min-h-[40px] w-full rounded-xl border border-slate-300 px-3 text-sm text-slate-900 focus:border-[#0066CC]"
				/>
			</div>
			<div>
				<label for="sa-create-role" class="mb-1 block text-xs font-semibold text-slate-700">
					{data.locale === 'id' ? 'Peran Sistem' : 'System Role'}
				</label>
				<select
					id="sa-create-role"
					name="role"
					class="min-h-[40px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-[#0066CC]"
				>
					<option value="super_admin">{t(data.locale, 'role.super_admin')}</option>
					<option value="admin" selected>{t(data.locale, 'role.admin')}</option>
					<option value="staff">{t(data.locale, 'role.staff')}</option>
					<option value="customer">{t(data.locale, 'role.customer')}</option>
				</select>
			</div>
			<div>
				<label for="sa-create-password" class="mb-1 block text-xs font-semibold text-slate-700">
					{t(data.locale, 'admin.tempPassword')}
				</label>
				<input
					id="sa-create-password"
					name="password"
					type="password"
					minlength="8"
					required
					class="min-h-[40px] w-full rounded-xl border border-slate-300 px-3 text-sm text-slate-900 focus:border-[#0066CC]"
				/>
			</div>
			<div class="flex items-end">
				<button
					type="submit"
					disabled={submitting}
					class="min-h-[40px] w-full rounded-xl bg-[#0066CC] px-4 text-sm font-semibold text-white transition-opacity hover:opacity-95 disabled:opacity-60"
				>
					{submitting ? t(data.locale, 'common.loading') : data.locale === 'id' ? 'Buat Akun' : 'Create Account'}
				</button>
			</div>
		</form>
	</section>

	<!-- Global Role Governance Table -->
	<section class="rounded-2xl border border-slate-200 bg-white p-5">
		<div class="flex flex-wrap items-center justify-between gap-3">
			<h2 class="flex items-center gap-2 text-base font-bold text-slate-900">
				<Users class="h-4 w-4 text-[#0066CC]" aria-hidden="true" />
				{data.locale === 'id' ? 'Daftar Akun & Tata Kelola Peran' : 'Accounts & Role Governance'}
			</h2>
			<div class="relative w-full sm:w-64">
				<Search class="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
				<label for="sa-user-search" class="sr-only">Search users</label>
				<input
					id="sa-user-search"
					type="search"
					bind:value={userQuery}
					placeholder={data.locale === 'id' ? 'Cari nama, email, peran...' : 'Search name, email, role...'}
					class="min-h-[36px] w-full rounded-xl border border-slate-300 pr-3 pl-9 text-xs text-slate-900 focus:border-[#0066CC]"
				/>
			</div>
		</div>

		<div class="mt-3 overflow-x-auto">
			<table class="w-full min-w-[680px] border-collapse text-left text-sm">
				<thead>
					<tr class="border-b border-slate-200 text-xs text-slate-500">
						<th class="py-2 pr-3 font-semibold">{data.locale === 'id' ? 'Pengguna' : 'User'}</th>
						<th class="py-2 pr-3 font-semibold">{data.locale === 'id' ? 'Peran Saat Ini' : 'Current Role'}</th>
						<th class="py-2 font-semibold">{data.locale === 'id' ? 'Ubah Peran / Status & Sandi' : 'Update Role / Status & Password'}</th>
					</tr>
				</thead>
				<tbody class="divide-y divide-slate-100">
					{#each filteredUsers as u (u.id)}
						<tr>
							<td class="py-3 pr-3 align-top">
								<p class="font-semibold text-slate-900">{u.fullName}</p>
								<p class="font-mono text-xs text-slate-500">{u.email}</p>
							</td>
							<td class="py-3 pr-3 align-top">
								<span class="inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold {roleBadgeClass(u.role)}">
									{t(data.locale, `role.${u.role}`)}
								</span>
								{#if !u.isActive}
									<span class="ml-1 rounded-full bg-rose-100 px-2 py-0.5 text-[11px] font-semibold text-rose-800">
										{data.locale === 'id' ? 'Nonaktif' : 'Inactive'}
									</span>
								{/if}
							</td>
							<td class="space-y-2 py-3 align-top">
								<form method="POST" action="?/updateUser" use:enhance class="flex flex-wrap items-center gap-2">
									<input type="hidden" name="userId" value={u.id} />
									<select
										name="role"
										aria-label={`Role ${u.email}`}
										class="min-h-[36px] rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-800"
									>
										<option value="super_admin" selected={u.role === 'super_admin'}>{t(data.locale, 'role.super_admin')}</option>
										<option value="admin" selected={u.role === 'admin'}>{t(data.locale, 'role.admin')}</option>
										<option value="staff" selected={u.role === 'staff'}>{t(data.locale, 'role.staff')}</option>
										<option value="customer" selected={u.role === 'customer'}>{t(data.locale, 'role.customer')}</option>
									</select>
									<select
										name="isActive"
										aria-label={`Status ${u.email}`}
										class="min-h-[36px] rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-800"
									>
										<option value="true" selected={u.isActive}>{data.locale === 'id' ? 'Aktif' : 'Active'}</option>
										<option value="false" selected={!u.isActive}>{data.locale === 'id' ? 'Nonaktif' : 'Inactive'}</option>
									</select>
									<button
										type="submit"
										class="min-h-[36px] rounded-lg border border-[#0066CC]/30 bg-[#EFF6FF] px-3 text-xs font-semibold text-[#004C99] hover:bg-[#DBEAFE]"
									>
										{data.locale === 'id' ? 'Simpan' : 'Save'}
									</button>
									<button
										type="button"
										onclick={() => (resetTargetId = resetTargetId === u.id ? null : u.id)}
										class="min-h-[36px] rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
									>
										{data.locale === 'id' ? 'Reset Sandi' : 'Reset Password'}
									</button>
								</form>

								{#if resetTargetId === u.id}
									<form
										method="POST"
										action="?/resetPassword"
										use:enhance={() => {
											return async ({ update }) => {
												resetTargetId = null;
												await update();
											};
										}}
										class="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 p-2.5"
									>
										<input type="hidden" name="userId" value={u.id} />
										<input
											type="password"
											name="newPassword"
											minlength="8"
											required
											placeholder={data.locale === 'id' ? 'Kata sandi baru (min 8 karakter)' : 'New temp password (min 8 chars)'}
											class="min-h-[34px] min-w-[200px] flex-1 rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900"
										/>
										<button
											type="submit"
											class="min-h-[34px] rounded-lg bg-[#C2410C] px-3 text-xs font-semibold text-white hover:bg-[#9A3412]"
										>
											{data.locale === 'id' ? 'Terapkan Sandi' : 'Apply Password'}
										</button>
									</form>
								{/if}
							</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	</section>

	<!-- Global Active Sessions Revocation -->
	<section class="rounded-2xl border border-slate-200 bg-white p-5">
		<div class="flex flex-wrap items-center justify-between gap-2">
			<div>
				<h2 class="flex items-center gap-2 text-base font-bold text-slate-900">
					<KeyRound class="h-4 w-4 text-[#0066CC]" aria-hidden="true" />
					{data.locale === 'id' ? 'Sesi Masuk Aktif Global' : 'Global Active Login Sessions'}
				</h2>
				<p class="mt-0.5 font-mono text-xs text-slate-500 tabular-nums">
					{data.activeSessions.length} {data.locale === 'id' ? 'sesi aktif' : 'active sessions'}
				</p>
			</div>

			{#if data.activeSessions.length > 1}
				<form method="POST" action="?/revokeAllOtherSessions" use:enhance>
					<button
						type="submit"
						class="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 text-xs font-semibold text-rose-800 hover:bg-rose-100"
					>
						<LogOut class="h-3.5 w-3.5" aria-hidden="true" />
						<span>{data.locale === 'id' ? 'Emergency: Cabut Semua Sesi Lain' : 'Emergency: Revoke All Other Sessions'}</span>
					</button>
				</form>
			{/if}
		</div>

		{#if data.activeSessions.length === 0}
			<p class="mt-3 text-sm text-slate-500">
				{data.locale === 'id' ? 'Tidak ada sesi aktif tercatat.' : 'No active sessions found.'}
			</p>
		{:else}
			<div class="mt-3 overflow-x-auto">
				<table class="w-full min-w-[620px] border-collapse text-left text-xs">
					<thead>
						<tr class="border-b border-slate-200 text-slate-500">
							<th class="py-2 pr-3 font-semibold">{data.locale === 'id' ? 'Akun' : 'Account'}</th>
							<th class="py-2 pr-3 font-semibold">{data.locale === 'id' ? 'Peran' : 'Role'}</th>
							<th class="py-2 pr-3 font-semibold">{data.locale === 'id' ? 'Kedaluwarsa' : 'Expires At'}</th>
							<th class="py-2 text-right font-semibold">{data.locale === 'id' ? 'Tindakan' : 'Action'}</th>
						</tr>
					</thead>
					<tbody class="divide-y divide-slate-100">
						{#each data.activeSessions as sess (sess.id)}
							<tr>
								<td class="py-2.5 pr-3">
									<p class="font-semibold text-slate-900">
										{sess.userFullName}
										{#if sess.id === data.currentSessionId}
											<span class="ml-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">
												{data.locale === 'id' ? 'Sesi Anda' : 'Current'}
											</span>
										{/if}
									</p>
									<p class="font-mono text-[11px] text-slate-500">{sess.userEmail}</p>
								</td>
								<td class="py-2.5 pr-3">
									<span class="rounded-full px-2 py-0.5 font-semibold {roleBadgeClass(sess.userRole)}">
										{t(data.locale, `role.${sess.userRole}`)}
									</span>
								</td>
								<td class="py-2.5 pr-3 font-mono text-slate-600 tabular-nums">
									{new Date(sess.expiresAt).toLocaleString(data.locale === 'id' ? 'id-ID' : 'en-US')}
								</td>
								<td class="py-2.5 text-right">
									{#if sess.id !== data.currentSessionId}
										<div class="inline-flex items-center gap-1.5">
											<form method="POST" action="?/revokeSession" use:enhance class="inline">
												<input type="hidden" name="sessionId" value={sess.id} />
												<input type="hidden" name="targetUserId" value={sess.userId} />
												<button
													type="submit"
													class="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-800 hover:bg-rose-100"
												>
													{data.locale === 'id' ? 'Cabut' : 'Revoke'}
												</button>
											</form>
											<form method="POST" action="?/revokeUserSessions" use:enhance class="inline">
												<input type="hidden" name="targetUserId" value={sess.userId} />
												<button
													type="submit"
													class="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
												>
													{data.locale === 'id' ? 'Semua Sesi Akun' : 'All User'}
												</button>
											</form>
										</div>
									{:else}
										<span class="text-[11px] text-slate-400">—</span>
									{/if}
								</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		{/if}
	</section>
</SuperAdminShell>

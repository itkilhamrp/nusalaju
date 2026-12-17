<!-- Copyright (C) 2026 Transport Reservation Contributors -->
<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->

<script lang="ts">
	import { enhance } from '$app/forms';
	import { Button } from 'konsta/svelte';
	import { AlertCircle, MapPin, Pencil, Plus, Search, X } from '@lucide/svelte';
	import { t } from '#lib/i18n/index.ts';
	import AdminShell from '#lib/components/admin/AdminShell.svelte';
	import AdminToast from '#lib/components/admin/AdminToast.svelte';

	let { data, form } = $props();
	let showCreateForm = $state(false);
	let searchQuery = $state('');
	let statusFilter = $state<'all' | 'active' | 'inactive'>('all');
	let editingId = $state<string | null>(null);
	let pendingId = $state<string | null>(null);
	let toastState = $state<{ message: string; tone: 'success' | 'error' } | null>(null);

	const filteredStations = $derived.by(() => {
		const q = searchQuery.trim().toLowerCase();
		return data.stations.filter((s) => {
			if (statusFilter === 'active' && !s.isActive) return false;
			if (statusFilter === 'inactive' && s.isActive) return false;
			if (!q) return true;
			return (
				s.code.toLowerCase().includes(q) ||
				s.name.toLowerCase().includes(q) ||
				s.city.toLowerCase().includes(q) ||
				(s.address ?? '').toLowerCase().includes(q)
			);
		});
	});

	const activeCount = $derived(data.stations.filter((s) => s.isActive).length);
</script>

<svelte:head>
	<title>{data.locale === 'id' ? 'Stasiun & Terminal' : 'Stations & Terminals'} — {t(data.locale, 'app.name')}</title>
</svelte:head>

<AdminShell
	locale={data.locale}
	activePath="/admin/stations"
	title={data.locale === 'id' ? 'Master Stasiun, Terminal & Pelabuhan' : 'Stations, Terminals & Ports'}
	subtitle={data.locale === 'id'
		? 'Kelola titik keberangkatan dan tujuan beserta alamat lengkap yang tampil pada kartu jadwal pelanggan.'
		: 'Manage boarding and arrival terminals along with full addresses shown on customer trip cards.'}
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
				<span>{data.locale === 'id' ? 'Tambah Stasiun' : 'Add Station'}</span>
			{/if}
		</button>
	{/snippet}

	{#if form?.errorCode}
		<div role="alert" class="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
			<AlertCircle class="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
			<span>{t(data.locale, `error.${form.errorCode}`)}</span>
		</div>
	{/if}

	<!-- Form Tambah Stasiun (Collapsible) -->
	{#if showCreateForm}
		<form
			method="POST"
			action="?/create"
			use:enhance={() => {
				return async ({ result, update }) => {
					if (result.type === 'success') {
						showCreateForm = false;
						toastState = {
							message: data.locale === 'id' ? 'Stasiun baru berhasil ditambahkan.' : 'New station created.',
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
				{data.locale === 'id' ? 'Tambah Stasiun / Terminal Baru' : 'Add New Station / Terminal'}
			</h2>
			<div class="grid gap-3 sm:grid-cols-12">
				<div class="sm:col-span-3">
					<label for="st-code" class="mb-1 block text-xs font-semibold text-slate-700">
						{data.locale === 'id' ? 'Kode (2–10 huruf/angka)' : 'Code (2–10 chars)'}
					</label>
					<input
						id="st-code"
						name="code"
						type="text"
						required
						minlength={2}
						maxlength={10}
						placeholder="JKT / BDG / SBY"
						class="min-h-[44px] w-full rounded-xl border border-slate-300 px-3 font-mono text-sm uppercase focus:border-[#0066CC] focus:outline-none"
					/>
				</div>
				<div class="sm:col-span-5">
					<label for="st-name" class="mb-1 block text-xs font-semibold text-slate-700">
						{data.locale === 'id' ? 'Nama Stasiun / Terminal / Pelabuhan' : 'Station / Terminal Name'}
					</label>
					<input
						id="st-name"
						name="name"
						type="text"
						required
						minlength={2}
						maxlength={120}
						placeholder={data.locale === 'id' ? 'Terminal Kampung Rambutan' : 'Kampung Rambutan Terminal'}
						class="min-h-[44px] w-full rounded-xl border border-slate-300 px-3 text-sm focus:border-[#0066CC] focus:outline-none"
					/>
				</div>
				<div class="sm:col-span-4">
					<label for="st-city" class="mb-1 block text-xs font-semibold text-slate-700">
						{data.locale === 'id' ? 'Kota / Kabupaten' : 'City'}
					</label>
					<input
						id="st-city"
						name="city"
						type="text"
						required
						minlength={2}
						maxlength={80}
						placeholder={data.locale === 'id' ? 'Jakarta Timur' : 'Jakarta'}
						class="min-h-[44px] w-full rounded-xl border border-slate-300 px-3 text-sm focus:border-[#0066CC] focus:outline-none"
					/>
				</div>
				<div class="sm:col-span-9">
					<label for="st-address" class="mb-1 block text-xs font-semibold text-slate-700">
						{data.locale === 'id' ? 'Alamat Lengkap / Titik Naik (Opsional)' : 'Full Address / Boarding Point (Optional)'}
					</label>
					<input
						id="st-address"
						name="address"
						type="text"
						maxlength={240}
						placeholder={data.locale === 'id' ? 'Jl. TB Simatupang, Ciracas, Jakarta Timur' : 'Street address or pier / gate info'}
						class="min-h-[44px] w-full rounded-xl border border-slate-300 px-3 text-sm focus:border-[#0066CC] focus:outline-none"
					/>
				</div>
				<div class="flex items-end sm:col-span-3">
					<Button type="submit" class="!h-auto min-h-[44px] w-full gap-1.5 py-2.5">
						<Plus class="h-4 w-4 shrink-0" aria-hidden="true" />
						<span>{data.locale === 'id' ? 'Simpan Stasiun' : 'Save Station'}</span>
					</Button>
				</div>
			</div>
		</form>
	{/if}

	<!-- Daftar Stasiun -->
	<section class="rounded-2xl border border-slate-200 bg-white shadow-xs">
		<div class="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-4">
			<div>
				<h2 class="text-base font-bold text-slate-900">
					{data.locale === 'id' ? `Daftar Stasiun (${filteredStations.length})` : `Stations (${filteredStations.length})`}
				</h2>
				<p class="tabular-nums text-xs text-slate-600">
					{activeCount} {data.locale === 'id' ? 'aktif' : 'active'} · {data.stations.length - activeCount} {data.locale === 'id' ? 'nonaktif' : 'inactive'}
				</p>
			</div>
			<div class="flex flex-wrap items-center gap-2">
				<div class="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-0.5 text-xs font-semibold">
					{#each [
						{ id: 'all', labelId: 'Semua', labelEn: 'All' },
						{ id: 'active', labelId: 'Aktif', labelEn: 'Active' },
						{ id: 'inactive', labelId: 'Nonaktif', labelEn: 'Inactive' }
					] as opt (opt.id)}
						<button
							type="button"
							onclick={() => (statusFilter = opt.id as 'all' | 'active' | 'inactive')}
							class="min-h-[34px] rounded-lg px-2.5 transition-colors {statusFilter === opt.id
								? 'bg-white text-[#0066CC] shadow-xs'
								: 'text-slate-600 hover:text-slate-900'}"
						>
							{data.locale === 'id' ? opt.labelId : opt.labelEn}
						</button>
					{/each}
				</div>
				<div class="relative w-full sm:w-56">
					<Search class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" aria-hidden="true" />
					<input
						type="search"
						bind:value={searchQuery}
						placeholder={data.locale === 'id' ? 'Cari kode, nama, atau kota...' : 'Search code, name, or city...'}
						class="min-h-[40px] w-full rounded-xl border border-slate-300 pl-9 pr-3 text-xs focus:border-[#0066CC] focus:outline-none"
					/>
				</div>
			</div>
		</div>

		<div class="divide-y divide-slate-100">
			{#each filteredStations as st (st.id)}
				<div class="p-4 space-y-3">
					<div class="flex flex-wrap items-start justify-between gap-3">
						<div class="space-y-0.5">
							<p class="text-sm font-bold text-slate-900">
								<span class="font-mono text-[#0066CC]">{st.code}</span> · {st.name}
							</p>
							<p class="text-xs font-medium text-slate-700">{st.city}</p>
							{#if st.address}
								<p class="flex items-center gap-1 text-xs text-slate-600">
									<MapPin class="h-3.5 w-3.5 shrink-0 text-slate-500" aria-hidden="true" />
									<span>{st.address}</span>
								</p>
							{/if}
						</div>

						<div class="flex flex-wrap items-center gap-2">
							<button
								type="button"
								onclick={() => (editingId = editingId === st.id ? null : st.id)}
								class="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50"
							>
								{#if editingId === st.id}
									<X class="h-3.5 w-3.5" aria-hidden="true" />
									<span>{t(data.locale, 'common.cancel')}</span>
								{:else}
									<Pencil class="h-3.5 w-3.5" aria-hidden="true" />
									<span>{data.locale === 'id' ? 'Edit' : 'Edit'}</span>
								{/if}
							</button>

							<form
								method="POST"
								action="?/toggle"
								use:enhance={() => {
									pendingId = st.id;
									return async ({ result, update }) => {
										pendingId = null;
										if (result.type === 'success') {
											toastState = {
												message:
													data.locale === 'id'
														? `Stasiun ${st.code} sekarang ${!st.isActive ? 'Aktif' : 'Nonaktif'}.`
														: `Station ${st.code} is now ${!st.isActive ? 'Active' : 'Inactive'}.`,
												tone: 'success'
											};
										}
										await update({ reset: false });
									};
								}}
							>
								<input type="hidden" name="id" value={st.id} />
								<input type="hidden" name="name" value={st.name} />
								<input type="hidden" name="city" value={st.city} />
								<input type="hidden" name="address" value={st.address ?? ''} />
								<input type="hidden" name="isActive" value={String(!st.isActive)} />
								<button
									type="submit"
									disabled={pendingId === st.id}
									class="min-h-[36px] rounded-full px-3.5 text-xs font-semibold transition-colors disabled:opacity-50 {st.isActive
										? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
										: 'bg-slate-100 text-slate-600 hover:bg-slate-200'}"
								>
									{st.isActive ? (data.locale === 'id' ? 'Aktif' : 'Active') : (data.locale === 'id' ? 'Nonaktif' : 'Inactive')}
								</button>
							</form>
						</div>
					</div>

					{#if editingId === st.id}
						<form
							method="POST"
							action="?/toggle"
							use:enhance={() => {
								pendingId = st.id;
								return async ({ result, update }) => {
									pendingId = null;
									if (result.type === 'success') {
										editingId = null;
										toastState = {
											message:
												data.locale === 'id'
													? `Perubahan stasiun ${st.code} tersimpan.`
													: `Station ${st.code} changes saved.`,
											tone: 'success'
										};
									}
									await update({ reset: false });
								};
							}}
							class="grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5 sm:grid-cols-12"
						>
							<input type="hidden" name="id" value={st.id} />
							<input type="hidden" name="isActive" value={String(st.isActive)} />
							<div class="sm:col-span-4">
								<label for={`edit-name-${st.id}`} class="mb-1 block text-xs font-semibold text-slate-700">
									{data.locale === 'id' ? 'Nama Stasiun' : 'Station Name'}
								</label>
								<input
									id={`edit-name-${st.id}`}
									name="name"
									type="text"
									required
									value={st.name}
									class="min-h-[40px] w-full rounded-xl border border-slate-300 bg-white px-3 text-xs"
								/>
							</div>
							<div class="sm:col-span-3">
								<label for={`edit-city-${st.id}`} class="mb-1 block text-xs font-semibold text-slate-700">
									{data.locale === 'id' ? 'Kota' : 'City'}
								</label>
								<input
									id={`edit-city-${st.id}`}
									name="city"
									type="text"
									required
									value={st.city}
									class="min-h-[40px] w-full rounded-xl border border-slate-300 bg-white px-3 text-xs"
								/>
							</div>
							<div class="sm:col-span-3">
								<label for={`edit-addr-${st.id}`} class="mb-1 block text-xs font-semibold text-slate-700">
									{data.locale === 'id' ? 'Alamat' : 'Address'}
								</label>
								<input
									id={`edit-addr-${st.id}`}
									name="address"
									type="text"
									value={st.address ?? ''}
									class="min-h-[40px] w-full rounded-xl border border-slate-300 bg-white px-3 text-xs"
								/>
							</div>
							<div class="flex items-end sm:col-span-2">
								<Button type="submit" disabled={pendingId === st.id} class="!h-auto min-h-[40px] w-full py-2 text-xs">
									{t(data.locale, 'common.save')}
								</Button>
							</div>
						</form>
					{/if}
				</div>
			{/each}
		</div>
	</section>
</AdminShell>

<AdminToast
	message={toastState?.message ?? null}
	tone={toastState?.tone ?? 'success'}
	onDismiss={() => (toastState = null)}
	closeLabel={t(data.locale, 'common.close')}
/>

<!-- Copyright (C) 2026 Transport Reservation Contributors -->
<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->

<script lang="ts">
	import { enhance } from '$app/forms';
	import { Button } from 'konsta/svelte';
	import { AlertCircle, ArrowLeftRight, Plus, Search, X } from '@lucide/svelte';
	import { t } from '#lib/i18n/index.ts';
	import AdminShell from '#lib/components/admin/AdminShell.svelte';
	import AdminToast from '#lib/components/admin/AdminToast.svelte';

	let { data, form } = $props();

	let showCreateForm = $state(false);
	let originStationId = $state('');
	let destinationStationId = $state('');
	let createReturn = $state(true);
	let searchQuery = $state('');
	let statusFilter = $state<'all' | 'active' | 'inactive'>('all');
	let pendingId = $state<string | null>(null);
	let toastState = $state<{ message: string; tone: 'success' | 'error' } | null>(null);

	const activeStations = $derived(data.stations.filter((s) => s.isActive));
	const stationMap = $derived(new Map(data.stations.map((s) => [s.id, s])));
	const sameStation = $derived(Boolean(originStationId && destinationStationId && originStationId === destinationStationId));

	const filteredRoutes = $derived.by(() => {
		const q = searchQuery.trim().toLowerCase();
		return data.routes.filter((r) => {
			if (statusFilter === 'active' && !r.isActive) return false;
			if (statusFilter === 'inactive' && r.isActive) return false;
			if (!q) return true;
			const o = stationMap.get(r.originStationId);
			const d = stationMap.get(r.destinationStationId);
			const text = `${o?.code ?? ''} ${o?.name ?? ''} ${o?.city ?? ''} ${d?.code ?? ''} ${d?.name ?? ''} ${d?.city ?? ''}`.toLowerCase();
			return text.includes(q);
		});
	});

	function swapStations() {
		const tmp = originStationId;
		originStationId = destinationStationId;
		destinationStationId = tmp;
	}
</script>

<svelte:head>
	<title>{data.locale === 'id' ? 'Rute Perjalanan' : 'Routes'} — {t(data.locale, 'app.name')}</title>
</svelte:head>

<AdminShell
	locale={data.locale}
	activePath="/admin/routes"
	title={data.locale === 'id' ? 'Master Rute Point-to-Point' : 'Point-to-Point Routes'}
	subtitle={data.locale === 'id'
		? 'Hubungkan stasiun asal dan tujuan. Anda dapat membuat rute pulang-pergi (PP) sekaligus dalam satu langkah.'
		: 'Connect origin and destination stations. You can also generate the return route automatically.'}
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
				<span>{data.locale === 'id' ? 'Tambah Rute' : 'Add Route'}</span>
			{/if}
		</button>
	{/snippet}

	{#if form?.errorCode}
		<div role="alert" class="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
			<AlertCircle class="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
			<span>{t(data.locale, `error.${form.errorCode}`)}</span>
		</div>
	{/if}

	<!-- Form Tambah Rute (Collapsible) -->
	{#if showCreateForm}
		<form
			method="POST"
			action="?/create"
			use:enhance={() => {
				return async ({ result, update }) => {
					if (result.type === 'success') {
						originStationId = '';
						destinationStationId = '';
						showCreateForm = false;
						toastState = {
							message: createReturn
								? data.locale === 'id'
									? 'Rute pergi & rute balik (PP) berhasil ditambahkan.'
									: 'Outbound and return routes created.'
								: data.locale === 'id'
									? 'Rute baru berhasil ditambahkan.'
									: 'New route created.',
							tone: 'success'
						};
					} else {
						showCreateForm = true;
					}
					await update({ reset: false });
				};
			}}
			class="rounded-2xl border border-[#0066CC]/25 bg-white p-5 shadow-xs space-y-4"
		>
			<h2 class="text-base font-bold text-slate-900">
				{data.locale === 'id' ? 'Tambah Rute Baru' : 'Add New Route'}
			</h2>

			<div class="grid items-end gap-3 sm:grid-cols-12">
				<div class="sm:col-span-5">
					<label for="originStationId" class="mb-1 block text-xs font-semibold text-slate-700">
						{data.locale === 'id' ? 'Stasiun Asal' : 'Origin Station'}
					</label>
					<select
						id="originStationId"
						name="originStationId"
						required
						bind:value={originStationId}
						class="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm focus:border-[#0066CC] focus:outline-none"
					>
						<option value="">-- {data.locale === 'id' ? 'Pilih Stasiun Asal' : 'Select Origin'} --</option>
						{#each activeStations as st (st.id)}
							<option value={st.id}>{st.code} · {st.name} ({st.city})</option>
						{/each}
					</select>
				</div>

				<div class="flex justify-center sm:col-span-1">
					<button
						type="button"
						onclick={swapStations}
						aria-label={data.locale === 'id' ? 'Tukar asal dan tujuan' : 'Swap origin and destination'}
						class="inline-flex h-[44px] w-[44px] items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-700 transition-colors hover:bg-slate-100"
					>
						<ArrowLeftRight class="h-4 w-4" aria-hidden="true" />
					</button>
				</div>

				<div class="sm:col-span-6">
					<label for="destinationStationId" class="mb-1 block text-xs font-semibold text-slate-700">
						{data.locale === 'id' ? 'Stasiun Tujuan' : 'Destination Station'}
					</label>
					<select
						id="destinationStationId"
						name="destinationStationId"
						required
						bind:value={destinationStationId}
						class="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm focus:border-[#0066CC] focus:outline-none"
					>
						<option value="">-- {data.locale === 'id' ? 'Pilih Stasiun Tujuan' : 'Select Destination'} --</option>
						{#each activeStations as st (st.id)}
							<option value={st.id}>{st.code} · {st.name} ({st.city})</option>
						{/each}
					</select>
				</div>
			</div>

			{#if sameStation}
				<p role="alert" class="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
					{data.locale === 'id'
						? 'Stasiun asal dan tujuan tidak boleh sama.'
						: 'Origin and destination stations must be different.'}
				</p>
			{/if}

			<div class="flex flex-wrap items-center justify-between gap-3">
				<label class="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-700">
					<input
						type="checkbox"
						name="createReturn"
						bind:checked={createReturn}
						class="h-4 w-4 rounded border-slate-300 text-[#0066CC]"
					/>
					<span>
						{data.locale === 'id'
							? 'Buat juga rute sebaliknya (Pulang-Pergi / PP) secara otomatis'
							: 'Also create the reverse (round-trip) route automatically'}
					</span>
				</label>

				<Button type="submit" disabled={sameStation} class="!h-auto min-h-[44px] w-full gap-1.5 py-2.5 sm:w-auto">
					<Plus class="h-4 w-4 shrink-0" aria-hidden="true" />
					<span>{data.locale === 'id' ? 'Simpan Rute' : 'Save Route'}</span>
				</Button>
			</div>
		</form>
	{/if}

	<!-- Daftar Rute -->
	<section class="rounded-2xl border border-slate-200 bg-white shadow-xs">
		<div class="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-4">
			<h2 class="text-base font-bold text-slate-900">
				{data.locale === 'id' ? `Daftar Rute (${filteredRoutes.length})` : `Routes (${filteredRoutes.length})`}
			</h2>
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
						placeholder={data.locale === 'id' ? 'Cari kode stasiun atau kota...' : 'Search station code or city...'}
						class="min-h-[40px] w-full rounded-xl border border-slate-300 pl-9 pr-3 text-xs focus:border-[#0066CC] focus:outline-none"
					/>
				</div>
			</div>
		</div>

		<div class="divide-y divide-slate-100">
			{#each filteredRoutes as r (r.id)}
				{@const origin = stationMap.get(r.originStationId)}
				{@const dest = stationMap.get(r.destinationStationId)}
				<div class="flex flex-wrap items-center justify-between gap-3 p-4">
					<div>
						<p class="text-sm font-bold text-slate-900">
							<span class="font-mono text-[#0066CC]">{origin?.code ?? r.originStationId}</span>
							{origin ? ` (${origin.city})` : ''}
							<span class="mx-1.5 text-slate-500">→</span>
							<span class="font-mono text-[#0066CC]">{dest?.code ?? r.destinationStationId}</span>
							{dest ? ` (${dest.city})` : ''}
						</p>
						<p class="text-xs text-slate-600">
							{origin?.name ?? ''} → {dest?.name ?? ''}
						</p>
					</div>
					<form
						method="POST"
						action="?/toggle"
						use:enhance={() => {
							pendingId = r.id;
							return async ({ result, update }) => {
								pendingId = null;
								if (result.type === 'success') {
									toastState = {
										message:
											data.locale === 'id'
												? `Status rute ${origin?.code ?? ''} → ${dest?.code ?? ''} diperbarui.`
												: `Route ${origin?.code ?? ''} → ${dest?.code ?? ''} status updated.`,
										tone: 'success'
									};
								}
								await update({ reset: false });
							};
						}}
					>
						<input type="hidden" name="id" value={r.id} />
						<input type="hidden" name="isActive" value={String(!r.isActive)} />
						<button
							type="submit"
							disabled={pendingId === r.id}
							class="min-h-[36px] rounded-full px-3.5 text-xs font-semibold transition-colors disabled:opacity-50 {r.isActive
								? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
								: 'bg-slate-100 text-slate-600 hover:bg-slate-200'}"
						>
							{r.isActive ? (data.locale === 'id' ? 'Aktif' : 'Active') : (data.locale === 'id' ? 'Nonaktif' : 'Inactive')}
						</button>
					</form>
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

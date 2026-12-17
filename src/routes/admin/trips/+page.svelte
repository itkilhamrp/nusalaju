<!-- Copyright (C) 2026 Transport Reservation Contributors -->
<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->

<script lang="ts">
	import { enhance } from '$app/forms';
	import { Button } from 'konsta/svelte';
	import { AlertCircle, CalendarRange, Plus, Search, Users, X } from '@lucide/svelte';
	import { t } from '#lib/i18n/index.ts';
	import { formatZonedDateTime } from '#lib/domain/time.ts';
	import { formatIdr } from '#lib/domain/pricing.ts';
	import { getAvailableSeatCount } from '#lib/domain/seat-availability.ts';
	import AdminShell from '#lib/components/admin/AdminShell.svelte';
	import AdminToast from '#lib/components/admin/AdminToast.svelte';
	import StatusBadge from '#lib/components/ui/StatusBadge.svelte';
	import Pagination from '#lib/components/ui/Pagination.svelte';
	import TransportModeLabel from '#lib/components/ui/TransportModeLabel.svelte';
	import ConfirmDialog from '#lib/components/ui/ConfirmDialog.svelte';

	let { data, form } = $props();
	const stationMap = $derived(new Map(data.stations.map((s) => [s.id, s])));

	let showCreateForm = $state(false);
	let searchQuery = $state('');
	let statusFilter = $state<'all' | 'scheduled' | 'cancelled'>('all');
	let fareEconomy = $state(120000);
	let fareBusiness = $state(180000);
	let fareVip = $state(250000);
	let cancelTargetId = $state<string | null>(null);
	let cancelTargetLabel = $state('');
	let cancelReasons = $state<Record<string, string>>({});
	let pendingCancelForm: HTMLFormElement | null = null;
	let toastState = $state<{ message: string; tone: 'success' | 'error' } | null>(null);

	const hasValidFare = $derived((fareEconomy || 0) > 0 || (fareBusiness || 0) > 0 || (fareVip || 0) > 0);
	const currentPageQuery = $derived(data.trips.page > 1 ? `&page=${data.trips.page}` : '');

	const filteredTrips = $derived.by(() => {
		const q = searchQuery.trim().toLowerCase();
		return data.trips.items.filter((trip) => {
			if (statusFilter !== 'all' && trip.status !== statusFilter) return false;
			if (!q) return true;
			const text = `${trip.originStation.city} ${trip.originStation.code} ${trip.destinationStation.city} ${trip.destinationStation.code} ${trip.vehicle.name} ${trip.vehicle.code}`.toLowerCase();
			return text.includes(q);
		});
	});

	function requestCancel(tripId: string, label: string, formEl: HTMLFormElement) {
		const reason = (cancelReasons[tripId] ?? '').trim();
		if (reason.length < 2) {
			formEl.reportValidity();
			return;
		}
		cancelTargetId = tripId;
		cancelTargetLabel = label;
		pendingCancelForm = formEl;
	}

	function confirmCancel() {
		const f = pendingCancelForm;
		cancelTargetId = null;
		pendingCancelForm = null;
		f?.requestSubmit();
	}
</script>

<svelte:head>
	<title>{data.locale === 'id' ? 'Jadwal Trip' : 'Trip Schedules'} — {t(data.locale, 'app.name')}</title>
</svelte:head>

<AdminShell
	locale={data.locale}
	activePath="/admin/trips"
	title={data.locale === 'id' ? 'Manajemen Jadwal Trip' : 'Trip Schedule Management'}
	subtitle={data.locale === 'id'
		? 'Buat jadwal keberangkatan tunggal, pantau sisa kursi aktual, atau batalkan jadwal dengan konfirmasi aman.'
		: 'Create single departures, monitor actual remaining seats, or safely cancel scheduled trips.'}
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
				<span>{data.locale === 'id' ? 'Tambah Jadwal' : 'Add Trip'}</span>
			{/if}
		</button>
		<a
			href="/admin/trips/generate"
			class="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#0066CC]/10 px-3.5 text-xs font-semibold text-[#0066CC] no-underline transition-colors hover:bg-[#0066CC]/20"
		>
			<CalendarRange class="h-4 w-4" aria-hidden="true" />
			<span>{data.locale === 'id' ? 'Generate Massal' : 'Bulk Generate'}</span>
		</a>
	{/snippet}

	{#if form?.errorCode}
		<div role="alert" class="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
			<AlertCircle class="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
			<span>{t(data.locale, `error.${form.errorCode}`)}</span>
		</div>
	{/if}

	<!-- Form Buat Trip (Collapsible) -->
	{#if showCreateForm}
		<form
			method="POST"
			action={`?/create${currentPageQuery}`}
			use:enhance={() => {
				return async ({ result, update }) => {
					if (result.type === 'success') {
						showCreateForm = false;
						toastState = {
							message: data.locale === 'id' ? 'Jadwal trip baru berhasil dibuat.' : 'New trip schedule created.',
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
				{data.locale === 'id' ? 'Tambah Jadwal Keberangkatan Tunggal' : 'Create Single Departure Trip'}
			</h2>

			<div class="grid gap-3 sm:grid-cols-12">
				<div class="sm:col-span-6">
					<label for="trip-route" class="mb-1 block text-xs font-semibold text-slate-700">
						{data.locale === 'id' ? 'Rute Perjalanan' : 'Route'}
					</label>
					<select
						id="trip-route"
						name="routeId"
						required
						class="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm focus:border-[#0066CC] focus:outline-none"
					>
						<option value="">-- {data.locale === 'id' ? 'Pilih Rute' : 'Select Route'} --</option>
						{#each data.routes as r (r.id)}
							{@const o = stationMap.get(r.originStationId)}
							{@const d = stationMap.get(r.destinationStationId)}
							<option value={r.id}>
								{o ? `${o.code} (${o.city})` : r.originStationId} → {d ? `${d.code} (${d.city})` : r.destinationStationId}
							</option>
						{/each}
					</select>
				</div>

				<div class="sm:col-span-6">
					<label for="trip-vehicle" class="mb-1 block text-xs font-semibold text-slate-700">
						{data.locale === 'id' ? 'Armada' : 'Vehicle'}
					</label>
					<select
						id="trip-vehicle"
						name="vehicleId"
						required
						class="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm focus:border-[#0066CC] focus:outline-none"
					>
						<option value="">-- {data.locale === 'id' ? 'Pilih Armada' : 'Select Vehicle'} --</option>
						{#each data.vehicles as v (v.id)}
							<option value={v.id}>
								[{t(data.locale, `mode.${v.transportMode}`)}] {v.code} · {v.name} ({v.layoutRows * v.layoutColumns} {data.locale === 'id' ? 'kursi' : 'seats'})
							</option>
						{/each}
					</select>
				</div>

				<div class="sm:col-span-4">
					<label for="trip-date" class="mb-1 block text-xs font-semibold text-slate-700">
						{data.locale === 'id' ? 'Tanggal Keberangkatan' : 'Departure Date'}
					</label>
					<input
						id="trip-date"
						name="departureDate"
						type="date"
						required
						class="min-h-[44px] w-full rounded-xl border border-slate-300 px-3 text-sm focus:border-[#0066CC] focus:outline-none"
					/>
				</div>

				<div class="sm:col-span-4">
					<label for="trip-time" class="mb-1 block text-xs font-semibold text-slate-700">
						{data.locale === 'id' ? 'Jam Berangkat' : 'Departure Time'}
					</label>
					<input
						id="trip-time"
						name="departureTime"
						type="time"
						required
						value="08:00"
						class="min-h-[44px] w-full rounded-xl border border-slate-300 px-3 text-sm focus:border-[#0066CC] focus:outline-none"
					/>
				</div>

				<div class="sm:col-span-4">
					<label for="trip-duration" class="mb-1 block text-xs font-semibold text-slate-700">
						{data.locale === 'id' ? 'Estimasi Durasi (menit)' : 'Estimated Duration (minutes)'}
					</label>
					<input
						id="trip-duration"
						name="durationMinutes"
						type="number"
						min={15}
						max={2880}
						value={180}
						required
						class="min-h-[44px] w-full rounded-xl border border-slate-300 px-3 text-sm tabular-nums focus:border-[#0066CC] focus:outline-none"
					/>
				</div>

				<div class="sm:col-span-4">
					<label for="trip-eco" class="mb-1 block text-xs font-semibold text-slate-700">
						{data.locale === 'id' ? 'Tarif Ekonomi (IDR)' : 'Economy Fare (IDR)'}
					</label>
					<input
						id="trip-eco"
						name="fareEconomy"
						type="number"
						min={0}
						step={1000}
						bind:value={fareEconomy}
						class="min-h-[44px] w-full rounded-xl border border-slate-300 px-3 text-sm tabular-nums focus:border-[#0066CC] focus:outline-none"
					/>
				</div>

				<div class="sm:col-span-4">
					<label for="trip-biz" class="mb-1 block text-xs font-semibold text-slate-700">
						{data.locale === 'id' ? 'Tarif Bisnis (IDR)' : 'Business Fare (IDR)'}
					</label>
					<input
						id="trip-biz"
						name="fareBusiness"
						type="number"
						min={0}
						step={1000}
						bind:value={fareBusiness}
						class="min-h-[44px] w-full rounded-xl border border-slate-300 px-3 text-sm tabular-nums focus:border-[#0066CC] focus:outline-none"
					/>
				</div>

				<div class="sm:col-span-4">
					<label for="trip-vip" class="mb-1 block text-xs font-semibold text-slate-700">
						{data.locale === 'id' ? 'Tarif Eksekutif (IDR)' : 'Executive Fare (IDR)'}
					</label>
					<input
						id="trip-vip"
						name="fareVip"
						type="number"
						min={0}
						step={1000}
						bind:value={fareVip}
						class="min-h-[44px] w-full rounded-xl border border-slate-300 px-3 text-sm tabular-nums focus:border-[#0066CC] focus:outline-none"
					/>
				</div>
			</div>

			{#if !hasValidFare}
				<p role="alert" class="text-xs font-medium text-red-700">
					{data.locale === 'id' ? 'Isi minimal satu tarif kelas lebih besar dari Rp 0.' : 'Enter at least one fare greater than Rp 0.'}
				</p>
			{/if}

			<Button type="submit" disabled={!hasValidFare} class="!h-auto min-h-[44px] w-full gap-1.5 py-2.5 sm:w-auto">
				<Plus class="h-4 w-4 shrink-0" aria-hidden="true" />
				<span>{data.locale === 'id' ? 'Simpan Jadwal Trip' : 'Save Trip Schedule'}</span>
			</Button>
		</form>
	{/if}

	<!-- Daftar Jadwal -->
	<section class="rounded-2xl border border-slate-200 bg-white shadow-xs">
		<div class="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-4">
			<h2 class="text-base font-bold text-slate-900">
				{data.locale === 'id' ? `Daftar Jadwal (${filteredTrips.length})` : `Trip Schedules (${filteredTrips.length})`}
			</h2>
			<div class="flex flex-wrap items-center gap-2">
				<div class="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-0.5 text-xs font-semibold">
					{#each [
						{ id: 'all', labelId: 'Semua', labelEn: 'All' },
						{ id: 'scheduled', labelId: 'Terjadwal', labelEn: 'Scheduled' },
						{ id: 'cancelled', labelId: 'Dibatalkan', labelEn: 'Cancelled' }
					] as opt (opt.id)}
						<button
							type="button"
							onclick={() => (statusFilter = opt.id as 'all' | 'scheduled' | 'cancelled')}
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
						placeholder={data.locale === 'id' ? 'Cari kota, kode, armada...' : 'Search city, code, vehicle...'}
						class="min-h-[40px] w-full rounded-xl border border-slate-300 pl-9 pr-3 text-xs focus:border-[#0066CC] focus:outline-none"
					/>
				</div>
			</div>
		</div>

		<div class="divide-y divide-slate-100">
			{#each filteredTrips as trip (trip.id)}
				{@const availableSeats = getAvailableSeatCount(trip)}
				{@const occupied = Math.max(0, trip.totalActiveSeats - availableSeats)}
				{@const pct = trip.totalActiveSeats > 0 ? Math.round((occupied / trip.totalActiveSeats) * 100) : 0}
				<div class="flex flex-wrap items-center justify-between gap-4 p-4">
					<div class="min-w-0 space-y-1.5">
						<div class="flex flex-wrap items-center gap-2">
							<p class="text-sm font-bold text-slate-900">
								{trip.originStation.city} ({trip.originStation.code}) → {trip.destinationStation.city} ({trip.destinationStation.code})
							</p>
							<StatusBadge status={trip.status} locale={data.locale} />
						</div>
						<div class="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-600">
							<TransportModeLabel mode={trip.vehicle.transportMode} locale={data.locale} vehicleName={trip.vehicle.name} />
							<span>· {formatZonedDateTime(trip.departureAt, data.timeZone, data.locale)}</span>
							<span class="font-semibold text-slate-800">· {formatIdr(trip.minPriceIdr, data.locale)}</span>
						</div>
						<div class="flex items-center gap-2.5">
							<div class="h-1.5 w-28 overflow-hidden rounded-full bg-slate-100">
								<div class="h-full rounded-full bg-[#0066CC]" style={`width: ${pct}%`}></div>
							</div>
							<span class="tabular-nums text-xs font-semibold text-slate-700">
								{data.locale === 'id'
									? `Tersisa ${availableSeats} / ${trip.totalActiveSeats} kursi (${occupied} terisi)`
									: `${availableSeats} / ${trip.totalActiveSeats} available (${occupied} occupied)`}
							</span>
						</div>
					</div>

					<div class="flex flex-wrap items-center gap-2">
						<a
							href={`/staff/trips/${trip.id}/manifest`}
							class="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 no-underline transition-colors hover:bg-slate-50"
						>
							<Users class="h-3.5 w-3.5 text-[#0066CC]" aria-hidden="true" />
							<span>Manifest</span>
						</a>
						<a
							href={`/staff/counter?tripId=${trip.id}`}
							class="inline-flex min-h-[36px] items-center rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 no-underline transition-colors hover:bg-slate-50"
						>
							{data.locale === 'id' ? 'Loket' : 'Counter'}
						</a>

						{#if trip.status === 'scheduled'}
							<form
								method="POST"
								action={`?/cancel${currentPageQuery}`}
								use:enhance={() => {
									return async ({ result, update }) => {
										if (result.type === 'success') {
											toastState = {
												message:
													data.locale === 'id'
														? 'Jadwal trip dibatalkan dan pesanan terdampak telah diproses.'
														: 'Trip cancelled and affected bookings updated.',
												tone: 'success'
											};
										}
										await update({ reset: false });
									};
								}}
								class="flex flex-wrap items-center gap-2"
							>
								<input type="hidden" name="tripId" value={trip.id} />
								<input
									name="reason"
									type="text"
									required
									minlength={2}
									bind:value={cancelReasons[trip.id]}
									placeholder={data.locale === 'id' ? 'Alasan batal...' : 'Cancel reason...'}
									class="min-h-[36px] w-40 rounded-xl border border-slate-300 px-2.5 text-xs focus:border-red-500 focus:outline-none"
								/>
								<button
									type="button"
									onclick={(e) => {
										const f = e.currentTarget.form;
										if (f) {
											requestCancel(
												trip.id,
												`${trip.originStation.code} → ${trip.destinationStation.code} (${formatZonedDateTime(trip.departureAt, data.timeZone, data.locale)})`,
												f
											);
										}
									}}
									class="min-h-[36px] rounded-xl border border-red-200 bg-red-50 px-3 text-xs font-semibold text-red-700 transition-colors hover:bg-red-100"
								>
									{data.locale === 'id' ? 'Batalkan Trip' : 'Cancel Trip'}
								</button>
							</form>
						{/if}
					</div>
				</div>
			{/each}
		</div>
	</section>

	<Pagination page={data.trips.page} totalPages={data.trips.totalPages} basePath="/admin/trips" query={{}} locale={data.locale} />

	<ConfirmDialog
		opened={cancelTargetId !== null}
		title={data.locale === 'id' ? 'Konfirmasi Pembatalan Jadwal Trip' : 'Confirm Trip Cancellation'}
		message={data.locale === 'id'
			? `Yakin ingin membatalkan jadwal ${cancelTargetLabel}? Seluruh pesanan aktif pada jadwal ini akan ikut dibatalkan.`
			: `Are you sure you want to cancel ${cancelTargetLabel}? All active bookings on this trip will be cancelled.`}
		locale={data.locale}
		onConfirm={confirmCancel}
		onCancel={() => {
			cancelTargetId = null;
			pendingCancelForm = null;
		}}
	/>
</AdminShell>

<AdminToast
	message={toastState?.message ?? null}
	tone={toastState?.tone ?? 'success'}
	onDismiss={() => (toastState = null)}
	closeLabel={t(data.locale, 'common.close')}
/>

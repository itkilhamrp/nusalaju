<!-- Copyright (C) 2026 Transport Reservation Contributors -->
<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->

<script lang="ts">
	import { enhance } from '$app/forms';
	import { Button } from 'konsta/svelte';
	import { AlertCircle, CheckCircle2 } from '@lucide/svelte';
	import { t } from '#lib/i18n/index.ts';
	import { formatZonedDateTime } from '#lib/domain/time.ts';
	import AdminShell from '#lib/components/admin/AdminShell.svelte';
	import AdminToast from '#lib/components/admin/AdminToast.svelte';

	let { data, form } = $props();
	const stationMap = $derived(new Map(data.stations.map((s) => [s.id, s])));

	let submitting = $state(false);
	let toastMsg = $state<string | null>(null);
	let toastTone = $state<'success' | 'error'>('success');

	function showToast(msg: string, tone: 'success' | 'error' = 'success') {
		toastTone = tone;
		toastMsg = msg;
	}

	const weekdayLabels = [
		{ v: 1, id: 'Sen', en: 'Mon' },
		{ v: 2, id: 'Sel', en: 'Tue' },
		{ v: 3, id: 'Rab', en: 'Wed' },
		{ v: 4, id: 'Kam', en: 'Thu' },
		{ v: 5, id: 'Jum', en: 'Fri' },
		{ v: 6, id: 'Sab', en: 'Sat' },
		{ v: 0, id: 'Min', en: 'Sun' }
	];

	function savedFare(seatClass: string, fallback: number): number {
		const found = form?.payload?.fares?.find((f) => f.seatClass === seatClass);
		return found ? found.priceIdr : fallback;
	}
</script>

<svelte:head>
	<title>{data.locale === 'id' ? 'Generate Jadwal Massal' : 'Bulk Generate Trips'} — {t(data.locale, 'app.name')}</title>
</svelte:head>

<AdminToast message={toastMsg} tone={toastTone} onDismiss={() => (toastMsg = null)} />

<AdminShell
	locale={data.locale}
	activePath="/admin/trips/generate"
	title={data.locale === 'id' ? 'Generate Jadwal Massal (Maks. 92 Hari)' : 'Bulk Generate Schedules (Max 92 Days)'}
	subtitle={data.locale === 'id'
		? 'Jadwalkan keberangkatan berulang berdasarkan hari operasional, pratinjau potensi bentrok armada, lalu konfirmasi.'
		: 'Generate recurring trips by operating weekdays, preview fleet conflicts, then confirm.'}
>
	{#if form?.errorCode}
		<div role="alert" class="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
			<AlertCircle class="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
			<span>{t(data.locale, `error.${form.errorCode}`)}</span>
		</div>
	{/if}

	{#if form?.confirmed}
		<div class="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
			<CheckCircle2 class="h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
			<span>
				{data.locale === 'id'
					? `Berhasil membuat ${form.confirmed.created.length} jadwal (${form.confirmed.skippedDepartures.length} dilewati karena bentrok/duplikat).`
					: `Created ${form.confirmed.created.length} trips (${form.confirmed.skippedDepartures.length} skipped due to overlap/duplicate).`}
			</span>
		</div>
	{/if}

	<form
		method="POST"
		action="?/preview"
		use:enhance={({ action }) => {
			submitting = true;
			const isConfirm = action.search.includes('?/confirm');
			return async ({ result, update }) => {
				await update({ reset: false });
				submitting = false;
				if (result.type === 'success') {
					if (isConfirm) {
						showToast(
							data.locale === 'id' ? 'Jadwal massal berhasil digenerate.' : 'Bulk schedules generated successfully.',
							'success'
						);
					} else {
						showToast(
							data.locale === 'id' ? 'Pratinjau jadwal siap diperiksa di bawah.' : 'Schedule preview ready below.',
							'success'
						);
					}
				} else if (result.type === 'failure') {
					showToast(
						data.locale === 'id' ? 'Gagal memproses jadwal. Periksa kembali isian.' : 'Failed to process schedules. Check inputs.',
						'error'
					);
				}
			};
		}}
		class="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
	>
		<div class="grid gap-3 sm:grid-cols-2">
			<div>
				<label for="gen-route" class="mb-1 block text-xs font-semibold text-slate-700">
					{data.locale === 'id' ? 'Rute Perjalanan' : 'Route'}
				</label>
				<select id="gen-route" name="routeId" required class="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm">
					<option value="">-- {data.locale === 'id' ? 'Pilih Rute' : 'Select Route'} --</option>
					{#each data.routes as r (r.id)}
						{@const o = stationMap.get(r.originStationId)}
						{@const d = stationMap.get(r.destinationStationId)}
						<option value={r.id} selected={form?.payload?.routeId === r.id}>
							{o ? `${o.code} (${o.city})` : r.originStationId} → {d ? `${d.code} (${d.city})` : r.destinationStationId}
						</option>
					{/each}
				</select>
			</div>

			<div>
				<label for="gen-vehicle" class="mb-1 block text-xs font-semibold text-slate-700">
					{data.locale === 'id' ? 'Armada' : 'Vehicle'}
				</label>
				<select id="gen-vehicle" name="vehicleId" required class="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm">
					<option value="">-- {data.locale === 'id' ? 'Pilih Armada' : 'Select Vehicle'} --</option>
					{#each data.vehicles as v (v.id)}
						<option value={v.id} selected={form?.payload?.vehicleId === v.id}>
							[{t(data.locale, `mode.${v.transportMode}`)}] {v.code} · {v.name}
						</option>
					{/each}
				</select>
			</div>
		</div>

		<div class="grid gap-3 sm:grid-cols-4">
			<div>
				<label for="gen-start" class="mb-1 block text-xs font-semibold text-slate-700">
					{data.locale === 'id' ? 'Tanggal Mulai' : 'Start Date'}
				</label>
				<input id="gen-start" name="startDate" type="date" required value={form?.payload?.startDate ?? ''} class="min-h-[44px] w-full rounded-xl border border-slate-300 px-3 text-sm" />
			</div>
			<div>
				<label for="gen-end" class="mb-1 block text-xs font-semibold text-slate-700">
					{data.locale === 'id' ? 'Tanggal Selesai' : 'End Date'}
				</label>
				<input id="gen-end" name="endDate" type="date" required value={form?.payload?.endDate ?? ''} class="min-h-[44px] w-full rounded-xl border border-slate-300 px-3 text-sm" />
			</div>
			<div>
				<label for="gen-time" class="mb-1 block text-xs font-semibold text-slate-700">
					{data.locale === 'id' ? 'Jam Berangkat' : 'Departure Time'}
				</label>
				<input id="gen-time" name="departureTime" type="time" required value={form?.payload?.departureTime ?? '08:00'} class="min-h-[44px] w-full rounded-xl border border-slate-300 px-3 text-sm" />
			</div>
			<div>
				<label for="gen-dur" class="mb-1 block text-xs font-semibold text-slate-700">
					{data.locale === 'id' ? 'Durasi (menit)' : 'Duration (min)'}
				</label>
				<input id="gen-dur" name="durationMinutes" type="number" min={15} max={2880} value={form?.payload?.durationMinutes ?? 180} required class="min-h-[44px] w-full rounded-xl border border-slate-300 px-3 text-sm tabular-nums" />
			</div>
		</div>

		<div>
			<p class="mb-1.5 text-xs font-semibold text-slate-700">
				{data.locale === 'id' ? 'Hari Operasional' : 'Operating Weekdays'}
			</p>
			<div class="flex flex-wrap gap-2">
				{#each weekdayLabels as day (day.v)}
					<label class="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-800">
						<input type="checkbox" name="weekdays" value={day.v} checked={!form?.payload || form.payload.weekdays.includes(day.v)} class="text-[#0066CC]" />
						{data.locale === 'id' ? day.id : day.en}
					</label>
				{/each}
			</div>
		</div>

		<div class="grid gap-3 sm:grid-cols-3">
			<div>
				<label for="gen-eco" class="mb-1 block text-xs font-semibold text-slate-700">
					{data.locale === 'id' ? 'Tarif Ekonomi (IDR)' : 'Economy Fare (IDR)'}
				</label>
				<input id="gen-eco" name="fareEconomy" type="number" min={0} step={1000} value={savedFare('economy', 120000)} class="min-h-[44px] w-full rounded-xl border border-slate-300 px-3 text-sm tabular-nums" />
			</div>
			<div>
				<label for="gen-biz" class="mb-1 block text-xs font-semibold text-slate-700">
					{data.locale === 'id' ? 'Tarif Bisnis (IDR)' : 'Business Fare (IDR)'}
				</label>
				<input id="gen-biz" name="fareBusiness" type="number" min={0} step={1000} value={savedFare('business', 180000)} class="min-h-[44px] w-full rounded-xl border border-slate-300 px-3 text-sm tabular-nums" />
			</div>
			<div>
				<label for="gen-vip" class="mb-1 block text-xs font-semibold text-slate-700">
					{data.locale === 'id' ? 'Tarif Eksekutif (IDR)' : 'Executive Fare (IDR)'}
				</label>
				<input id="gen-vip" name="fareVip" type="number" min={0} step={1000} value={savedFare('executive', 250000)} class="min-h-[44px] w-full rounded-xl border border-slate-300 px-3 text-sm tabular-nums" />
			</div>
		</div>

		<div class="flex flex-wrap gap-3 pt-1">
			<Button type="submit" disabled={submitting} class="!h-auto min-h-[44px] py-2.5 gap-2 sm:w-auto">
				{submitting
					? data.locale === 'id'
						? 'Memproses...'
						: 'Processing...'
					: data.locale === 'id'
						? 'Pratinjau Jadwal'
						: 'Preview Schedule'}
			</Button>
			<Button type="submit" formaction="?/confirm" disabled={submitting} class="!h-auto min-h-[44px] py-2.5 gap-2 sm:w-auto !bg-emerald-700">
				{submitting
					? data.locale === 'id'
						? 'Memproses...'
						: 'Processing...'
					: data.locale === 'id'
						? 'Konfirmasi & Generate'
						: 'Confirm & Generate'}
			</Button>
		</div>
	</form>

	{#if form?.preview}
		<section class="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4 text-sm">
			<div class="flex flex-wrap items-center justify-between gap-2">
				<h2 class="text-base font-bold text-slate-900">
					{data.locale === 'id' ? 'Hasil Pratinjau Jadwal' : 'Schedule Preview Result'}
				</h2>
				<div class="flex flex-wrap gap-2 text-xs font-semibold tabular-nums">
					<span class="rounded-full bg-emerald-50 px-3 py-1 text-emerald-700">
						{data.locale === 'id' ? 'Akan dibuat:' : 'To create:'} {form.preview.toCreate.length}
					</span>
					<span class="rounded-full bg-amber-50 px-3 py-1 text-amber-800">
						{data.locale === 'id' ? 'Bentrok dilewati:' : 'Conflicts skipped:'} {form.preview.toSkip.length}
					</span>
				</div>
			</div>

			<div class="grid gap-4 sm:grid-cols-2">
				<div class="rounded-xl border border-emerald-200 bg-emerald-50/40 p-3.5 space-y-2">
					<p class="text-xs font-bold text-emerald-800">
						{data.locale === 'id' ? `Daftar Jadwal Siap Dibuat (${form.preview.toCreate.length})` : `Ready to Create (${form.preview.toCreate.length})`}
					</p>
					{#if form.preview.toCreate.length === 0}
						<p class="text-xs text-slate-600">{data.locale === 'id' ? 'Tidak ada jadwal baru.' : 'No new departures.'}</p>
					{:else}
						<ul class="max-h-48 space-y-1 overflow-y-auto text-xs text-slate-700 tabular-nums">
							{#each form.preview.toCreate as item (item.departureAt)}
								<li>· {formatZonedDateTime(item.departureAt, data.timeZone, data.locale)}</li>
							{/each}
						</ul>
					{/if}
				</div>

				<div class="rounded-xl border border-amber-200 bg-amber-50/40 p-3.5 space-y-2">
					<p class="text-xs font-bold text-amber-900">
						{data.locale === 'id' ? `Dilewati Karena Bentrok (${form.preview.toSkip.length})` : `Skipped Conflicts (${form.preview.toSkip.length})`}
					</p>
					{#if form.preview.toSkip.length === 0}
						<p class="text-xs text-slate-600">{data.locale === 'id' ? 'Tidak ada bentrok armada.' : 'No fleet conflicts.'}</p>
					{:else}
						<ul class="max-h-48 space-y-1 overflow-y-auto text-xs text-amber-900 tabular-nums">
							{#each form.preview.toSkip as item (item.departureAt)}
								<li>· {formatZonedDateTime(item.departureAt, data.timeZone, data.locale)}</li>
							{/each}
						</ul>
					{/if}
				</div>
			</div>
		</section>
	{/if}
</AdminShell>

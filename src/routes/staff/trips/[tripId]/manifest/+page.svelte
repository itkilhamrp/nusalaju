<!-- Copyright (C) 2026 Transport Reservation Contributors -->
<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->

<script lang="ts">
	import { enhance } from '$app/forms';
	import {
		AlertCircle,
		ArrowLeft,
		CheckCircle2,
		Printer,
		Search
	} from '@lucide/svelte';
	import { t } from '#lib/i18n/index.ts';
	import { formatZonedDateTime } from '#lib/domain/time.ts';
	import StaffShell from '#lib/components/staff/StaffShell.svelte';
	import CopyCodeButton from '#lib/components/ui/CopyCodeButton.svelte';
	import TransportModeLabel from '#lib/components/ui/TransportModeLabel.svelte';

	let { data, form } = $props();
	let searchQuery = $state('');
	let filterStatus = $state<'all' | 'boarded' | 'pending'>('all');

	const checkedInCount = $derived(data.rows.filter((r) => r.checkedInAt !== null).length);
	const boardingPct = $derived(
		data.rows.length > 0 ? Math.round((checkedInCount / data.rows.length) * 100) : 0
	);

	const filteredRows = $derived.by(() => {
		const q = searchQuery.trim().toLowerCase();
		return data.rows.filter((row) => {
			if (filterStatus === 'boarded' && !row.checkedInAt) return false;
			if (filterStatus === 'pending' && row.checkedInAt) return false;
			if (!q) return true;
			return (
				row.seatLabel.toLowerCase().includes(q) ||
				row.passengerName.toLowerCase().includes(q) ||
				row.bookingCode.toLowerCase().includes(q) ||
				row.ticketCode.toLowerCase().includes(q)
			);
		});
	});
</script>

<svelte:head>
	<title>Manifest {data.trip.originStation.code}-{data.trip.destinationStation.code} — {t(data.locale, 'app.name')}</title>
</svelte:head>

<StaffShell
	locale={data.locale}
	activePath="/staff"
	title={`Manifest · ${data.trip.originStation.code} → ${data.trip.destinationStation.code}`}
	subtitle={`${data.trip.vehicle.name} · ${formatZonedDateTime(data.trip.departureAt, data.timeZone, data.locale)}`}
	userRole={data.user?.role}
>
	{#snippet headerAction()}
		<a
			href="/staff"
			class="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 no-underline transition-colors hover:bg-slate-50"
		>
			<ArrowLeft class="h-4 w-4" aria-hidden="true" />
			<span>{t(data.locale, 'common.back')}</span>
		</a>
		<button
			type="button"
			onclick={() => window.print()}
			class="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#0066CC] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#0052A3]"
		>
			<Printer class="h-4 w-4" aria-hidden="true" />
			<span>{data.locale === 'id' ? 'Cetak Manifest' : 'Print Manifest'}</span>
		</button>
	{/snippet}

	{#if form?.errorCode}
		<div
			role="alert"
			class="no-print flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 print:hidden"
		>
			<AlertCircle class="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
			<span>{t(data.locale, `error.${form.errorCode}`)}</span>
		</div>
	{/if}

	{#if form?.checkedInName}
		<div class="no-print flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 print:hidden">
			<CheckCircle2 class="h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
			<span>
				<strong>{form.checkedInName}</strong>
				(<span class="font-mono">{form.checkedInTicket}</span>) — {data.locale === 'id' ? 'berhasil check-in.' : 'checked in.'}
			</span>
		</div>
	{/if}

	<div class="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs print:border-0 print:p-0 print:shadow-none space-y-5">
		<!-- Manifest Header & Boarding Progress -->
		<div class="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4">
			<div>
				<h2 class="text-xl font-bold text-slate-900">
					Manifest: {data.trip.originStation.name} ({data.trip.originStation.code}) →
					{data.trip.destinationStation.name} ({data.trip.destinationStation.code})
				</h2>
				<div class="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm text-slate-600">
					<TransportModeLabel
						mode={data.trip.vehicle.transportMode}
						locale={data.locale}
						vehicleName={data.trip.vehicle.name}
					/>
					<span>· {formatZonedDateTime(data.trip.departureAt, data.timeZone, data.locale)}</span>
				</div>
			</div>

			<div class="min-w-[180px] space-y-1.5 text-right text-sm">
				<p class="tabular-nums font-bold text-slate-900">
					{data.rows.length} / {data.trip.totalActiveSeats} {data.locale === 'id' ? 'terisi' : 'occupied'}
				</p>
				<p class="tabular-nums text-xs font-semibold text-emerald-700">
					{checkedInCount} / {data.rows.length} checked-in ({boardingPct}%)
				</p>
				<div class="no-print h-2 w-full overflow-hidden rounded-full bg-slate-100 print:hidden">
					<div
						class="h-full rounded-full bg-emerald-600"
						style={`width: ${boardingPct}%`}
					></div>
				</div>
			</div>
		</div>

		<!-- Local Search & Boarding Filter (hidden in print) -->
		{#if data.rows.length > 0}
			<div class="no-print flex flex-wrap items-center justify-between gap-3 print:hidden">
				<div class="relative min-w-[220px] flex-1">
					<Search class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" aria-hidden="true" />
					<input
						type="search"
						bind:value={searchQuery}
						placeholder={data.locale === 'id'
							? 'Cari kursi, nama penumpang, kode booking...'
							: 'Search seat, passenger name, booking code...'}
						aria-label={data.locale === 'id' ? 'Cari penumpang manifest' : 'Search manifest passengers'}
						class="min-h-[40px] w-full rounded-xl border border-slate-300 pl-9 pr-3 text-sm text-slate-900 focus:border-[#0066CC] focus:outline-none"
					/>
				</div>

				<div class="flex flex-wrap gap-1.5">
					{#each [
						{ id: 'all', label: data.locale === 'id' ? 'Semua' : 'All' },
						{ id: 'pending', label: data.locale === 'id' ? 'Belum Check-In' : 'Not Boarded' },
						{ id: 'boarded', label: data.locale === 'id' ? 'Sudah Check-In' : 'Boarded' }
					] as tab (tab.id)}
						<button
							type="button"
							onclick={() => (filterStatus = tab.id as 'all' | 'boarded' | 'pending')}
							class="min-h-[36px] rounded-full border px-3 text-xs font-semibold transition-colors {filterStatus === tab.id
								? 'border-[#0066CC] bg-[#0066CC] text-white'
								: 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'}"
						>
							{tab.label}
						</button>
					{/each}
				</div>
			</div>
		{/if}

		{#if data.rows.length === 0}
			<p class="py-6 text-center text-sm text-slate-600">
				{data.locale === 'id' ? 'Belum ada penumpang terkonfirmasi.' : 'No confirmed passengers yet.'}
			</p>
		{:else if filteredRows.length === 0}
			<p class="py-6 text-center text-sm text-slate-600">
				{data.locale === 'id' ? 'Tidak ada penumpang yang cocok dengan filter.' : 'No passengers match the current filter.'}
			</p>
		{:else}
			<div class="overflow-x-auto">
				<table class="w-full text-left text-sm">
					<thead>
						<tr class="border-b border-slate-200 text-xs uppercase text-slate-600">
							<th class="py-2 pr-3">{data.locale === 'id' ? 'Kursi' : 'Seat'}</th>
							<th class="py-2 pr-3">{data.locale === 'id' ? 'Penumpang' : 'Passenger'}</th>
							<th class="py-2 pr-3">Booking</th>
							<th class="py-2 pr-3">Ticket</th>
							<th class="py-2">Check-In</th>
						</tr>
					</thead>
					<tbody class="divide-y divide-slate-100">
						{#each filteredRows as row (row.ticketCode)}
							<tr>
								<td class="py-2.5 pr-3 font-mono font-bold text-[#0066CC]">{row.seatLabel}</td>
								<td class="py-2.5 pr-3 font-medium text-slate-900">{row.passengerName}</td>
								<td class="py-2.5 pr-3">
									<div class="no-print print:hidden">
										<CopyCodeButton code={row.bookingCode} locale={data.locale} label="kode booking" size="xs" />
									</div>
									<span class="hidden font-mono text-xs text-slate-700 print:inline">{row.bookingCode}</span>
								</td>
								<td class="py-2.5 pr-3">
									<div class="no-print print:hidden">
										<CopyCodeButton code={row.ticketCode} locale={data.locale} label="kode tiket" size="xs" />
									</div>
									<span class="hidden font-mono text-xs text-slate-700 print:inline">{row.ticketCode}</span>
								</td>
								<td class="py-2.5 text-xs">
									{#if row.checkedInAt}
										<span class="inline-flex items-center gap-1 font-semibold text-emerald-700">
											<CheckCircle2 class="h-3.5 w-3.5" aria-hidden="true" />
											{formatZonedDateTime(row.checkedInAt, data.timeZone, data.locale)}
										</span>
									{:else}
										<form method="POST" action="?/checkIn" use:enhance class="no-print inline print:hidden">
											<input type="hidden" name="ticketCode" value={row.ticketCode} />
											<button
												type="submit"
												class="inline-flex min-h-[32px] items-center rounded-lg bg-[#0066CC] px-3 text-xs font-semibold text-white transition-colors hover:bg-[#0052A3]"
											>
												Check-In
											</button>
										</form>
										<span class="hidden print:inline text-slate-600">—</span>
									{/if}
								</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		{/if}
	</div>
</StaffShell>

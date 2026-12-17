<!-- Copyright (C) 2026 Transport Reservation Contributors -->
<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->

<script lang="ts">
	import { Button } from 'konsta/svelte';
	import { Download } from '@lucide/svelte';
	import { t } from '#lib/i18n/index.ts';
	import { formatIdr } from '#lib/domain/pricing.ts';
	import { formatZonedDateTime } from '#lib/domain/time.ts';
	import AdminShell from '#lib/components/admin/AdminShell.svelte';
	import EmptyState from '#lib/components/ui/EmptyState.svelte';

	let { data } = $props();

	const totalGross = $derived(data.sales.reduce((s, r) => s + r.grossIdr, 0));
	const totalRefunds = $derived(data.sales.reduce((s, r) => s + r.refundsIdr, 0));
	const totalNet = $derived(data.sales.reduce((s, r) => s + r.netIdr, 0));
	const totalTickets = $derived(data.sales.reduce((s, r) => s + r.ticketsSold, 0));

	function isoOffset(daysDelta: number): string {
		const d = new Date();
		d.setDate(d.getDate() + daysDelta);
		return d.toISOString().slice(0, 10);
	}

	const todayIso = isoOffset(0);
	const monthStartIso = `${todayIso.slice(0, 8)}01`;

	const datePresets = $derived([
		{ label: data.locale === 'id' ? 'Hari Ini' : 'Today', start: todayIso, end: todayIso },
		{ label: data.locale === 'id' ? '7 Hari' : 'Last 7d', start: isoOffset(-6), end: todayIso },
		{ label: data.locale === 'id' ? '30 Hari' : 'Last 30d', start: isoOffset(-29), end: todayIso },
		{ label: data.locale === 'id' ? 'Bulan Ini' : 'This Month', start: monthStartIso, end: todayIso }
	]);
</script>

<svelte:head>
	<title>{data.locale === 'id' ? 'Laporan & CSV' : 'Reports & CSV'} — {t(data.locale, 'app.name')}</title>
</svelte:head>

<AdminShell
	locale={data.locale}
	activePath="/admin/reports"
	title={data.locale === 'id' ? 'Laporan Penjualan & Okupansi' : 'Sales & Occupancy Reports'}
	subtitle={data.locale === 'id'
		? 'Pantau pendapatan kotor, refund, pendapatan bersih, dan tingkat keterisian armada lalu unduh CSV.'
		: 'Monitor gross revenue, refunds, net revenue, and fleet occupancy rates with CSV export.'}
>
	{#snippet headerAction()}
		<a
			href={`/admin/reports/sales.csv?start=${data.startDate}&end=${data.endDate}`}
			class="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 no-underline transition-colors hover:bg-slate-50"
		>
			<Download class="h-4 w-4 text-[#0066CC]" aria-hidden="true" />
			<span>{data.locale === 'id' ? 'CSV Penjualan' : 'Sales CSV'}</span>
		</a>
		<a
			href={`/admin/reports/occupancy.csv?start=${data.startDate}&end=${data.endDate}`}
			class="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 no-underline transition-colors hover:bg-slate-50"
		>
			<Download class="h-4 w-4 text-[#0066CC]" aria-hidden="true" />
			<span>{data.locale === 'id' ? 'CSV Okupansi' : 'Occupancy CSV'}</span>
		</a>
	{/snippet}

	<!-- Filter Periode & Preset Cepat -->
	<form method="GET" class="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
		<div class="flex flex-wrap items-end gap-3">
			<div>
				<label for="start" class="mb-1 block text-xs font-semibold text-slate-700">
					{data.locale === 'id' ? 'Tanggal Mulai' : 'Start Date'}
				</label>
				<input id="start" name="start" type="date" value={data.startDate} class="min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm" />
			</div>
			<div>
				<label for="end" class="mb-1 block text-xs font-semibold text-slate-700">
					{data.locale === 'id' ? 'Tanggal Akhir' : 'End Date'}
				</label>
				<input id="end" name="end" type="date" value={data.endDate} class="min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm" />
			</div>
			<Button type="submit" class="!h-auto min-h-[44px] py-2.5 sm:w-auto">
				{data.locale === 'id' ? 'Terapkan' : 'Apply'}
			</Button>
			<div class="flex flex-wrap gap-1.5 sm:ml-auto">
				{#each datePresets as p (p.label)}
					{@const isActive = data.startDate === p.start && data.endDate === p.end}
					<a
						href={`/admin/reports?start=${p.start}&end=${p.end}`}
						data-sveltekit-noscroll
						class="inline-flex min-h-[36px] items-center rounded-xl border px-3 text-xs font-semibold no-underline transition-colors {isActive
							? 'border-[#0066CC] bg-[#0066CC] text-white'
							: 'border-slate-200 bg-slate-50 text-slate-700 hover:border-[#0066CC]/40 hover:text-[#0066CC]'}"
					>
						{p.label}
					</a>
				{/each}
			</div>
		</div>
	</form>

	<!-- 4 Kartu KPI -->
	<div class="grid grid-cols-2 gap-3 lg:grid-cols-4">
		<div class="rounded-2xl border border-slate-200 bg-white p-4">
			<p class="text-xs font-medium text-slate-600">{data.locale === 'id' ? 'Pendapatan Kotor' : 'Gross Revenue'}</p>
			<p class="tabular-nums mt-1 text-xl font-bold text-slate-900">{formatIdr(totalGross, data.locale)}</p>
		</div>
		<div class="rounded-2xl border border-slate-200 bg-white p-4">
			<p class="text-xs font-medium text-slate-600">{data.locale === 'id' ? 'Total Refund' : 'Total Refunds'}</p>
			<p class="tabular-nums mt-1 text-xl font-bold text-amber-700">{formatIdr(totalRefunds, data.locale)}</p>
		</div>
		<div class="rounded-2xl border border-slate-200 bg-white p-4">
			<p class="text-xs font-medium text-slate-600">{data.locale === 'id' ? 'Pendapatan Bersih' : 'Net Revenue'}</p>
			<p class="tabular-nums mt-1 text-xl font-bold text-emerald-700">{formatIdr(totalNet, data.locale)}</p>
		</div>
		<div class="rounded-2xl border border-slate-200 bg-white p-4">
			<p class="text-xs font-medium text-slate-600">{data.locale === 'id' ? 'Tiket Terjual' : 'Tickets Sold'}</p>
			<p class="tabular-nums mt-1 text-xl font-bold text-[#0066CC]">{totalTickets}</p>
		</div>
	</div>

	<!-- Ringkasan Penjualan Harian -->
	<section class="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
		<h2 class="mb-3 text-base font-bold text-slate-900">
			{data.locale === 'id' ? 'Ringkasan Penjualan Harian' : 'Daily Sales Summary'}
		</h2>
		{#if data.sales.length === 0}
			<EmptyState message={data.locale === 'id' ? 'Belum ada transaksi terkonfirmasi pada rentang tanggal ini.' : 'No confirmed sales in this date range.'} />
		{:else}
			<div class="overflow-x-auto">
				<table class="w-full text-left text-sm">
					<thead>
						<tr class="border-b border-slate-200 text-xs text-slate-600">
							<th class="py-2 pr-3 font-semibold">{data.locale === 'id' ? 'Tanggal' : 'Date'}</th>
							<th class="py-2 pr-3 font-semibold">{data.locale === 'id' ? 'Rute' : 'Route'}</th>
							<th class="py-2 pr-3 text-right font-semibold">{data.locale === 'id' ? 'Pesanan' : 'Bookings'}</th>
							<th class="py-2 pr-3 text-right font-semibold">{data.locale === 'id' ? 'Tiket' : 'Tickets'}</th>
							<th class="py-2 text-right font-semibold">{data.locale === 'id' ? 'Bersih (IDR)' : 'Net (IDR)'}</th>
						</tr>
					</thead>
					<tbody class="divide-y divide-slate-100">
						{#each data.sales as row (`${row.day}-${row.routeLabel}`)}
							<tr>
								<td class="py-2.5 pr-3 font-mono text-xs">{row.day}</td>
								<td class="py-2.5 pr-3 font-medium text-slate-900">{row.routeLabel}</td>
								<td class="py-2.5 pr-3 text-right tabular-nums">{row.bookingsConfirmed}</td>
								<td class="py-2.5 pr-3 text-right tabular-nums">{row.ticketsSold}</td>
								<td class="py-2.5 text-right tabular-nums font-semibold text-slate-900">{formatIdr(row.netIdr, data.locale)}</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		{/if}
	</section>

	<!-- Okupansi Per Jadwal Trip -->
	<section class="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
		<h2 class="mb-3 text-base font-bold text-slate-900">
			{data.locale === 'id' ? 'Okupansi Per Jadwal Trip' : 'Trip Occupancy'}
		</h2>
		{#if data.occupancy.length === 0}
			<EmptyState message={data.locale === 'id' ? 'Tidak ada jadwal trip pada rentang tanggal ini.' : 'No trips scheduled in this date range.'} />
		{:else}
			<div class="overflow-x-auto">
				<table class="w-full text-left text-sm">
					<thead>
						<tr class="border-b border-slate-200 text-xs text-slate-600">
							<th class="py-2 pr-3 font-semibold">{data.locale === 'id' ? 'Berangkat' : 'Departure'}</th>
							<th class="py-2 pr-3 font-semibold">{data.locale === 'id' ? 'Rute' : 'Route'}</th>
							<th class="py-2 pr-3 font-semibold">{data.locale === 'id' ? 'Armada' : 'Vehicle'}</th>
							<th class="py-2 text-right font-semibold">{data.locale === 'id' ? 'Okupansi' : 'Occupancy'}</th>
						</tr>
					</thead>
					<tbody class="divide-y divide-slate-100">
						{#each data.occupancy as row (row.tripId)}
							<tr>
								<td class="py-2.5 pr-3 text-xs text-slate-700">{formatZonedDateTime(row.departureAt, data.timeZone, data.locale)}</td>
								<td class="py-2.5 pr-3 font-medium text-slate-900">{row.routeLabel}</td>
								<td class="py-2.5 pr-3 text-xs text-slate-600">{row.vehicleName}</td>
								<td class="py-2.5 text-right">
									<div class="inline-flex items-center gap-2">
										<div class="hidden h-1.5 w-20 overflow-hidden rounded-full bg-slate-100 sm:block">
											<div class="h-full rounded-full bg-[#0066CC]" style={`width: ${Math.min(100, row.occupancyPercent)}%`}></div>
										</div>
										<span class="tabular-nums text-xs font-semibold text-slate-900">
											{row.seatsSold}/{row.activeSeats} ({row.occupancyPercent}%)
										</span>
									</div>
								</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		{/if}
	</section>
</AdminShell>

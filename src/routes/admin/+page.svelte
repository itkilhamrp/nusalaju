<!-- Copyright (C) 2026 Transport Reservation Contributors -->
<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->

<script lang="ts">
	import {
		AlertTriangle,
		ArrowRight,
		Bus,
		CalendarClock,
		ClipboardCheck,
		FileText,
		MapPin,
		Route,
		Users
	} from '@lucide/svelte';
	import { t } from '#lib/i18n/index.ts';
	import { formatZonedDateTime, formatZonedTime } from '#lib/domain/time.ts';
	import { getAvailableSeatCount } from '#lib/domain/seat-availability.ts';
	import AdminShell from '#lib/components/admin/AdminShell.svelte';
	import TransportModeLabel from '#lib/components/ui/TransportModeLabel.svelte';

	let { data } = $props();

	const kpis = $derived([
		{
			href: '/admin/stations',
			label: data.locale === 'id' ? 'Stasiun / Terminal' : 'Stations',
			value: data.counts.stations,
			accent: 'text-slate-900',
			icon: MapPin
		},
		{
			href: '/admin/routes',
			label: data.locale === 'id' ? 'Rute Aktif' : 'Routes',
			value: data.counts.routes,
			accent: 'text-slate-900',
			icon: Route
		},
		{
			href: '/admin/vehicles',
			label: data.locale === 'id' ? 'Armada' : 'Fleet',
			value: data.counts.vehicles,
			accent: 'text-slate-900',
			icon: Bus
		},
		{
			href: '/admin/trips',
			label: data.locale === 'id' ? 'Trip Hari Ini' : "Today's Trips",
			value: data.counts.todayTrips,
			accent: 'text-[#0066CC]',
			icon: CalendarClock
		},
		{
			href: '/staff/verifications',
			label: data.locale === 'id' ? 'Antrean Verifikasi' : 'Pending Verify',
			value: data.counts.pendingVerifications,
			accent: data.counts.pendingVerifications > 0 ? 'text-amber-700' : 'text-emerald-700',
			icon: ClipboardCheck
		}
	]);
</script>

<svelte:head>
	<title>{t(data.locale, 'nav.admin')} — {t(data.locale, 'app.name')}</title>
</svelte:head>

<AdminShell
	locale={data.locale}
	activePath="/admin"
	title={data.locale === 'id' ? 'Dasbor Administrasi' : 'Administration Dashboard'}
	subtitle={data.locale === 'id'
		? 'Ringkasan operasional real-time, pusat tindakan prioritas, okupansi hari ini, dan jejak audit terbaru.'
		: 'Real-time operational overview, priority actions, today occupancy, and recent audit activity.'}
>
	<!-- Pusat Tindakan Prioritas -->
	{#if !data.bankConfigured || data.counts.pendingVerifications > 0}
		<section class="space-y-3">
			{#if !data.bankConfigured}
				<div class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
					<div class="flex items-start gap-2.5">
						<AlertTriangle class="mt-0.5 h-5 w-5 shrink-0 text-amber-700" aria-hidden="true" />
						<div>
							<p class="font-bold">
								{data.locale === 'id' ? 'Rekening Bank Operator Belum Diatur' : 'Operator Bank Account Not Configured'}
							</p>
							<p class="text-xs text-amber-900">
								{data.locale === 'id'
									? 'Pelanggan tidak dapat melihat rekening tujuan transfer sebelum Anda mengisinya di Pengaturan Bisnis.'
									: 'Customers cannot see transfer bank details until configured in Business Settings.'}
							</p>
						</div>
					</div>
					<a
						href="/admin/settings"
						class="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-amber-700 px-3.5 text-xs font-semibold text-white no-underline transition-colors hover:bg-amber-800"
					>
						<span>{data.locale === 'id' ? 'Atur Rekening' : 'Configure Bank'}</span>
						<ArrowRight class="h-3.5 w-3.5" aria-hidden="true" />
					</a>
				</div>
			{/if}

			{#if data.counts.pendingVerifications > 0}
				<div class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#0066CC]/25 bg-[#0066CC]/5 p-4 text-sm text-slate-900">
					<div class="flex items-start gap-2.5">
						<ClipboardCheck class="mt-0.5 h-5 w-5 shrink-0 text-[#0066CC]" aria-hidden="true" />
						<div>
							<p class="font-bold">
								{data.locale === 'id'
									? `${data.counts.pendingVerifications} bukti transfer menunggu verifikasi`
									: `${data.counts.pendingVerifications} bank transfer(s) awaiting verification`}
							</p>
							<p class="text-xs text-slate-600">
								{data.locale === 'id'
									? 'Segera periksa mutasi rekening agar e-ticket pelanggan terbit tepat waktu.'
									: 'Review incoming bank statements promptly to issue customer e-tickets.'}
							</p>
						</div>
					</div>
					<a
						href="/staff/verifications"
						class="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#0066CC] px-3.5 text-xs font-semibold text-white no-underline transition-colors hover:bg-[#0052A3]"
					>
						<span>{data.locale === 'id' ? 'Buka Antrean' : 'Open Queue'}</span>
						<ArrowRight class="h-3.5 w-3.5" aria-hidden="true" />
					</a>
				</div>
			{/if}
		</section>
	{/if}

	<!-- 5 Kartu KPI Interaktif -->
	<div class="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
		{#each kpis as kpi (kpi.href)}
			{@const Icon = kpi.icon}
			<a
				href={kpi.href}
				class="group rounded-2xl border border-slate-200 bg-white p-4 shadow-xs no-underline transition-colors hover:border-[#0066CC]/40"
			>
				<div class="flex items-center justify-between text-slate-500">
					<Icon class="h-4 w-4 text-[#0066CC]" aria-hidden="true" />
					<ArrowRight class="h-3.5 w-3.5 text-slate-500 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
				</div>
				<p class="tabular-nums mt-2 text-2xl font-bold {kpi.accent}">{kpi.value}</p>
				<p class="mt-0.5 text-xs font-medium text-slate-600">{kpi.label}</p>
			</a>
		{/each}
	</div>

	<!-- Live Operational Snapshot (Zero duplicate sidebar menu directory) -->
	<div class="grid gap-5 lg:grid-cols-12">
		<!-- Keberangkatan Hari Ini & Okupansi -->
		<section class="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-7">
			<div class="mb-3 flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
				<h2 class="text-base font-bold text-slate-900">
					{data.locale === 'id' ? 'Keberangkatan Hari Ini & Okupansi' : "Today's Departures & Occupancy"}
				</h2>
				<a
					href="/admin/trips"
					class="inline-flex items-center gap-1 text-xs font-semibold text-[#0066CC] no-underline hover:underline"
				>
					<span>{data.locale === 'id' ? 'Semua Jadwal' : 'All Trips'}</span>
					<ArrowRight class="h-3.5 w-3.5" aria-hidden="true" />
				</a>
			</div>

			{#if data.todayTrips.length === 0}
				<p class="py-6 text-center text-sm text-slate-600">
					{data.locale === 'id' ? 'Belum ada keberangkatan terjadwal hari ini.' : 'No departures scheduled today.'}
				</p>
			{:else}
				<div class="divide-y divide-slate-100">
					{#each data.todayTrips as trip (trip.id)}
						{@const avail = getAvailableSeatCount(trip)}
						{@const occupied = Math.max(0, trip.totalActiveSeats - avail)}
						{@const pct = trip.totalActiveSeats > 0 ? Math.round((occupied / trip.totalActiveSeats) * 100) : 0}
						<div class="flex flex-wrap items-center justify-between gap-3 py-3">
							<div class="min-w-0 flex-1 space-y-1">
								<p class="text-sm font-bold text-slate-900">
									<span class="tabular-nums text-[#0066CC]">
										{formatZonedTime(trip.departureAt, data.timeZone, data.locale)}
									</span>
									· {trip.originStation.code} → {trip.destinationStation.code}
								</p>
								<TransportModeLabel
									mode={trip.vehicle.transportMode}
									locale={data.locale}
									vehicleName={trip.vehicle.name}
								/>
							</div>
							<div class="flex items-center gap-3">
								<div class="text-right">
									<p class="tabular-nums text-xs font-bold text-slate-900">
										{occupied}/{trip.totalActiveSeats} ({pct}%)
									</p>
									<div class="mt-1 h-1.5 w-20 overflow-hidden rounded-full bg-slate-100">
										<div
											class="h-full rounded-full {pct >= 90 ? 'bg-red-600' : pct >= 60 ? 'bg-amber-500' : 'bg-[#0066CC]'}"
											style={`width: ${pct}%`}
										></div>
									</div>
								</div>
								<a
									href={`/staff/trips/${trip.id}/manifest`}
									class="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-[#0066CC]/10 px-2.5 text-xs font-semibold text-[#0066CC] no-underline hover:bg-[#0066CC]/20"
								>
									<Users class="h-3.5 w-3.5" aria-hidden="true" />
									<span>Manifest</span>
								</a>
							</div>
						</div>
					{/each}
				</div>
			{/if}
		</section>

		<!-- Aktivitas Audit Terbaru -->
		<section class="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-5">
			<div class="mb-3 flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
				<h2 class="text-base font-bold text-slate-900">
					{data.locale === 'id' ? 'Aktivitas Audit Terbaru' : 'Recent Audit Activity'}
				</h2>
				<a
					href="/admin/audit-logs"
					class="inline-flex items-center gap-1 text-xs font-semibold text-[#0066CC] no-underline hover:underline"
				>
					<span>{data.locale === 'id' ? 'Lihat Semua' : 'View All'}</span>
					<ArrowRight class="h-3.5 w-3.5" aria-hidden="true" />
				</a>
			</div>

			{#if data.recentAuditLogs.length === 0}
				<p class="py-6 text-center text-sm text-slate-600">
					{data.locale === 'id' ? 'Belum ada catatan aktivitas.' : 'No activity recorded yet.'}
				</p>
			{:else}
				<div class="divide-y divide-slate-100">
					{#each data.recentAuditLogs as log (log.id)}
						<div class="py-2.5 text-xs space-y-0.5">
							<div class="flex items-center justify-between gap-2">
								<span class="inline-flex items-center gap-1 font-mono font-bold text-[#0066CC]">
									<FileText class="h-3 w-3 shrink-0" aria-hidden="true" />
									{log.action}
								</span>
								<span class="tabular-nums text-slate-600">
									{formatZonedDateTime(log.createdAt, data.timeZone, data.locale)}
								</span>
							</div>
							<p class="truncate text-slate-600">
								{log.entityType} · <span class="font-mono text-slate-800">{log.entityId}</span>
							</p>
						</div>
					{/each}
				</div>
			{/if}
		</section>
	</div>
</AdminShell>

<!-- Copyright (C) 2026 Transport Reservation Contributors -->
<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->

<script lang="ts">
	import { Block } from 'konsta/svelte';
	import { ArrowLeft, CheckCircle2, MapPin, Printer } from '@lucide/svelte';
	import { t } from '#lib/i18n/index.ts';
	import { formatDuration, formatZonedDateTime, formatZonedTime } from '#lib/domain/time.ts';
	import CopyCodeButton from '#lib/components/ui/CopyCodeButton.svelte';
	import TransportModeLabel from '#lib/components/ui/TransportModeLabel.svelte';

	let { data } = $props();
</script>

<svelte:head>
	<title>E-Ticket {data.booking.bookingCode} — {data.settings.operator_name}</title>
</svelte:head>

<div class="mx-auto max-w-2xl py-6">
	<Block class="!my-0 space-y-5">
		<div class="no-print flex items-center justify-between gap-3">
			<a
				href={data.user?.role === 'staff' || data.user?.role === 'admin'
					? `/staff/bookings/${data.booking.bookingCode}`
					: `/bookings/${data.booking.bookingCode}`}
				class="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-medium text-brand-primary no-underline hover:underline"
			>
				<ArrowLeft class="h-4 w-4" aria-hidden="true" />
				{t(data.locale, 'common.back')}
			</a>
			<button
				type="button"
				onclick={() => window.print()}
				class="interactive-transition inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-brand-primary px-4 text-sm font-semibold text-white hover:opacity-95"
			>
				<Printer class="h-4 w-4" aria-hidden="true" />
				{t(data.locale, 'ticket.printButton')}
			</button>
		</div>

		{#each data.tickets as ticket (ticket.id)}
			<article
				class="break-inside-avoid overflow-hidden rounded-2xl border border-black/12 bg-white shadow-xs print:border-slate-400 print:shadow-none"
			>
				<!-- Boarding Pass Top Header -->
				<div class="flex flex-wrap items-center justify-between gap-3 bg-brand-primary px-6 py-4 text-white">
					<div>
						<p class="text-[0.75rem] font-semibold uppercase tracking-wide text-white/90">
							{data.settings.operator_name} · E-Boarding Pass
						</p>
						<h1 class="mt-0.5 text-[1.125rem] font-bold">
							{data.booking.trip.originStation.city} ({data.booking.trip.originStation.code}) →
							{data.booking.trip.destinationStation.city} ({data.booking.trip.destinationStation.code})
						</h1>
					</div>
					<div class="text-right">
						<p class="text-[0.75rem] text-white/90">{t(data.locale, 'booking.code')}</p>
						<div class="mt-0.5 flex justify-end no-print print:hidden">
							<CopyCodeButton code={data.booking.bookingCode} locale={data.locale} label="kode booking" size="sm" variant="on-brand" />
						</div>
						<p class="hidden font-mono text-[1.0625rem] font-bold tracking-wider print:block">
							{data.booking.bookingCode}
						</p>
					</div>
				</div>

				<!-- Route & Timing Section -->
				<div class="space-y-4 p-6">
					<div class="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#F2F2F7] px-4 py-3">
						<div>
							<p class="text-[0.75rem] text-[#52525B]">{t(data.locale, 'trip.departure')}</p>
							<p class="tabular-nums text-[1rem] font-bold text-[#111827]">
								{formatZonedDateTime(data.booking.trip.departureAt, data.timeZone, data.locale)}
							</p>
							<p class="text-[0.8125rem] text-[#52525B]">{data.booking.trip.originStation.name}</p>
						</div>
						<div class="text-right">
							<p class="text-[0.75rem] text-[#52525B]">{t(data.locale, 'trip.arrival')}</p>
							<p class="tabular-nums text-[1rem] font-bold text-[#111827]">
								{formatZonedTime(data.booking.trip.arrivalAt, data.timeZone, data.locale)}
							</p>
							<p class="tabular-nums text-[0.8125rem] text-[#52525B]">
								{formatDuration(data.booking.trip.departureAt, data.booking.trip.arrivalAt, data.locale)}
							</p>
						</div>
					</div>

					{#if data.booking.trip.originStation.address}
						<p class="flex items-start gap-1.5 text-[0.8125rem] text-[#52525B]">
							<MapPin class="mt-0.5 h-4 w-4 shrink-0 text-brand-primary" aria-hidden="true" />
							<span>{data.booking.trip.originStation.address}</span>
						</p>
					{/if}

					<!-- Perforated Boarding Pass Divider -->
					<div class="border-t-2 border-dashed border-slate-200 pt-4">
						<div class="flex flex-col items-center justify-between gap-5 sm:flex-row">
							<div class="w-full space-y-3 text-sm">
								<div>
									<p class="text-xs text-[#52525B]">
										{data.locale === 'id' ? 'Penumpang' : 'Passenger'}
									</p>
									<p class="text-base font-bold text-[#111827]">{ticket.passengerName}</p>
								</div>
								<div class="grid grid-cols-2 gap-3">
									<div>
										<p class="text-xs text-[#52525B]">{data.locale === 'id' ? 'Kursi' : 'Seat'}</p>
										<p class="font-mono text-lg font-bold text-brand-primary">{ticket.seatLabel}</p>
									</div>
									<div>
										<p class="text-xs text-[#52525B]">{data.locale === 'id' ? 'Kelas' : 'Class'}</p>
										<p class="font-semibold text-[#111827]">
											{t(data.locale, `seatClass.${ticket.seatClass}`)}
										</p>
									</div>
								</div>
								<div>
									<p class="text-xs text-[#52525B]">
										{data.locale === 'id' ? 'Moda & Armada' : 'Transport Mode & Vehicle'}
									</p>
									<div class="mt-0.5">
										<TransportModeLabel
											mode={data.booking.trip.vehicle.transportMode}
											locale={data.locale}
											vehicleName={data.booking.trip.vehicle.name}
										/>
									</div>
								</div>
								<div>
									<p class="text-xs text-[#52525B]">
										{data.locale === 'id' ? 'Kode Tiket' : 'Ticket Code'}
									</p>
									<div class="mt-1 no-print print:hidden">
										<CopyCodeButton code={ticket.ticketCode} locale={data.locale} label="kode tiket" size="sm" />
									</div>
									<p class="mt-1 hidden font-mono text-sm font-bold text-[#111827] print:block">{ticket.ticketCode}</p>
								</div>
								{#if ticket.checkedInAt}
									<div
										class="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800"
									>
										<CheckCircle2 class="h-3.5 w-3.5" aria-hidden="true" />
										{t(data.locale, 'checkin.alreadyBoarded')}
									</div>
								{/if}
							</div>

							<div class="flex shrink-0 flex-col items-center rounded-xl border border-black/12 bg-white p-3">
								<div class="h-[164px] w-[164px] [&>svg]:h-full [&>svg]:w-full">
									{@html ticket.qrSvg}
								</div>
								<span class="mt-1.5 font-mono text-xs font-semibold text-[#374151]">
									{ticket.ticketCode}
								</span>
							</div>
						</div>
					</div>
				</div>
			</article>
		{/each}
	</Block>
</div>

<!-- Copyright (C) 2026 Transport Reservation Contributors -->
<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->

<script lang="ts">
	import { enhance } from '$app/forms';
	import { Button } from 'konsta/svelte';
	import {
		AlertCircle,
		ArrowLeft,
		CheckCircle2,
		Ticket,
		XCircle
	} from '@lucide/svelte';
	import { t } from '#lib/i18n/index.ts';
	import { formatIdr } from '#lib/domain/pricing.ts';
	import { formatZonedDateTime } from '#lib/domain/time.ts';
	import StaffShell from '#lib/components/staff/StaffShell.svelte';
	import CopyCodeButton from '#lib/components/ui/CopyCodeButton.svelte';
	import StatusBadge from '#lib/components/ui/StatusBadge.svelte';
	import TransportModeLabel from '#lib/components/ui/TransportModeLabel.svelte';
	import ConfirmDialog from '#lib/components/ui/ConfirmDialog.svelte';

	let { data, form } = $props();
	let submitting = $state(false);
	let cancelFormEl = $state<HTMLFormElement | undefined>();
	let cancelReason = $state('');
	let showCancelConfirm = $state(false);

	function requestCancelConfirm() {
		if (!cancelFormEl) return;
		if (!cancelFormEl.reportValidity()) return;
		showCancelConfirm = true;
	}

	function confirmCancellation() {
		showCancelConfirm = false;
		cancelFormEl?.requestSubmit();
	}
</script>

<svelte:head>
	<title>Staff · {data.booking.bookingCode} — {t(data.locale, 'app.name')}</title>
</svelte:head>

<StaffShell
	locale={data.locale}
	activePath="/staff/bookings"
	title={`${data.locale === 'id' ? 'Detail Pesanan' : 'Booking Detail'} · ${data.booking.bookingCode}`}
	subtitle={`${data.booking.trip.originStation.city} (${data.booking.trip.originStation.code}) → ${data.booking.trip.destinationStation.city} (${data.booking.trip.destinationStation.code})`}
	userRole={data.user?.role}
>
	{#snippet headerAction()}
		<a
			href="/staff/bookings"
			class="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 no-underline transition-colors hover:bg-slate-50"
		>
			<ArrowLeft class="h-4 w-4" aria-hidden="true" />
			<span>{data.locale === 'id' ? 'Kembali ke Daftar Pesanan' : 'Back to Bookings'}</span>
		</a>
	{/snippet}

	{#if form?.errorCode}
		<div
			role="alert"
			class="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
		>
			<AlertCircle class="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
			<span>{t(data.locale, `error.${form.errorCode}`)}</span>
		</div>
	{/if}

	{#if form?.cancelled || form?.refundPaid}
		<div class="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
			<CheckCircle2 class="h-4 w-4 shrink-0" aria-hidden="true" />
			<span>{data.locale === 'id' ? 'Status pesanan diperbarui.' : 'Booking status updated.'}</span>
		</div>
	{/if}

	<!-- Summary Card -->
	<section class="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
		<div class="flex flex-wrap items-center justify-between gap-3">
			<div class="space-y-1">
				<div class="flex flex-wrap items-center gap-2">
					<CopyCodeButton code={data.booking.bookingCode} locale={data.locale} label="kode booking" size="lg" />
					<StatusBadge status={data.booking.status} locale={data.locale} />
					{#if data.booking.refundStatus !== 'none'}
						<span class="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold uppercase text-amber-800">
							Refund: {data.booking.refundStatus}
						</span>
					{/if}
				</div>
				<p class="text-sm font-semibold text-slate-800">
					{data.booking.contactName} · <span class="font-normal text-slate-600">{data.booking.contactPhone}</span>
					{#if data.booking.contactEmail}
						· <span class="font-normal text-slate-600">{data.booking.contactEmail}</span>
					{/if}
				</p>
			</div>

			<div class="text-right">
				<p class="text-xs font-medium text-slate-600">{data.locale === 'id' ? 'Total Tagihan' : 'Total Amount'}</p>
				<p class="tabular-nums text-xl font-bold text-[#0066CC]">
					{formatIdr(data.booking.totalAmountIdr, data.locale)}
				</p>
			</div>
		</div>

		<div class="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3 text-sm text-slate-600">
			<div class="flex flex-wrap items-center gap-x-2.5 gap-y-1">
				<TransportModeLabel
					mode={data.booking.trip.vehicle.transportMode}
					locale={data.locale}
					vehicleName={data.booking.trip.vehicle.name}
				/>
				<span>· {formatZonedDateTime(data.booking.trip.departureAt, data.timeZone, data.locale)}</span>
			</div>
			{#if data.booking.status === 'confirmed'}
				<div class="flex flex-wrap items-center gap-2">
					<a
						href={`/staff/check-in?code=${encodeURIComponent(data.booking.bookingCode)}`}
						class="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-3.5 text-xs font-semibold text-emerald-800 no-underline transition-colors hover:bg-emerald-100"
					>
						<CheckCircle2 class="h-4 w-4" aria-hidden="true" />
						<span>{data.locale === 'id' ? 'Buka di Check-In' : 'Open Check-In'}</span>
					</a>
					<a
						href={`/bookings/${data.booking.bookingCode}/ticket`}
						class="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#0066CC]/10 px-3.5 text-xs font-semibold text-[#0066CC] no-underline transition-colors hover:bg-[#0066CC]/20"
					>
						<Ticket class="h-4 w-4" aria-hidden="true" />
						<span>{data.locale === 'id' ? 'Buka E-Ticket' : 'Open E-Ticket'}</span>
					</a>
				</div>
			{/if}
		</div>

		<!-- Cancellation / Refund History -->
		{#if data.booking.cancelReason || data.booking.refundStatus !== 'none'}
			<div class="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900 space-y-1">
				{#if data.booking.cancelReason}
					<p>
						<strong>{data.locale === 'id' ? 'Alasan Pembatalan:' : 'Cancellation Reason:'}</strong>
						{data.booking.cancelReason}
					</p>
				{/if}
				{#if data.booking.refundStatus !== 'none'}
					<p class="tabular-nums">
						<strong>{data.locale === 'id' ? 'Refund:' : 'Refund:'}</strong>
						{formatIdr(data.booking.refundAmountIdr, data.locale)} ({data.booking.refundStatus})
						{#if data.booking.refundNote}
							· {data.booking.refundNote}
						{/if}
					</p>
				{/if}
			</div>
		{/if}
	</section>

	<!-- Passengers & Seats Table -->
	<section class="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
		<h2 class="text-base font-bold text-slate-900">
			{data.locale === 'id' ? 'Daftar Penumpang & Kursi' : 'Passengers & Seats'} ({data.booking.seats.length})
		</h2>
		<div class="overflow-x-auto">
			<table class="w-full text-left text-sm">
				<thead>
					<tr class="border-b border-slate-200 text-xs uppercase text-slate-600">
						<th class="py-2 pr-3">{data.locale === 'id' ? 'Kursi' : 'Seat'}</th>
						<th class="py-2 pr-3">{data.locale === 'id' ? 'Penumpang' : 'Passenger'}</th>
						<th class="py-2 pr-3">{data.locale === 'id' ? 'Kelas' : 'Class'}</th>
						<th class="py-2 pr-3 text-right">{data.locale === 'id' ? 'Tarif' : 'Fare'}</th>
						<th class="py-2">{data.locale === 'id' ? 'Check-In' : 'Check-In'}</th>
					</tr>
				</thead>
				<tbody class="divide-y divide-slate-100">
					{#each data.booking.seats as seat (seat.id)}
						<tr>
							<td class="py-2.5 pr-3 font-mono font-bold text-[#0066CC]">{seat.seatLabel}</td>
							<td class="py-2.5 pr-3 font-medium text-slate-900">
								{seat.passengerName}
								{#if seat.ticketCode}
									<div class="mt-1">
										<CopyCodeButton code={seat.ticketCode} locale={data.locale} label="kode tiket" size="xs" />
									</div>
								{/if}
							</td>
							<td class="py-2.5 pr-3 text-xs text-slate-700">
								{t(data.locale, `seatClass.${seat.seatClass}`)}
							</td>
							<td class="tabular-nums py-2.5 pr-3 text-right font-medium text-slate-900">
								{formatIdr(seat.priceIdr, data.locale)}
							</td>
							<td class="py-2.5 text-xs">
								{#if seat.checkedInAt}
									<span class="inline-flex items-center gap-1 font-semibold text-emerald-700">
										<CheckCircle2 class="h-3.5 w-3.5" aria-hidden="true" />
										{formatZonedDateTime(seat.checkedInAt, data.timeZone, data.locale)}
									</span>
								{:else}
									<span class="text-slate-600">—</span>
								{/if}
							</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	</section>

	{#if data.booking.status === 'confirmed' || data.booking.status === 'pending_payment' || data.booking.status === 'awaiting_verification'}
		<form
			bind:this={cancelFormEl}
			method="POST"
			action="?/cancel"
			use:enhance={() => {
				submitting = true;
				return async ({ update }) => {
					submitting = false;
					await update();
				};
			}}
			class="rounded-2xl border border-red-200 bg-white p-5 shadow-xs space-y-3"
		>
			<h2 class="text-sm font-bold text-red-700">
				{data.locale === 'id' ? 'Batalkan Pesanan (Petugas)' : 'Cancel Booking (Staff)'}
			</h2>
			<div>
				<label for="reason" class="mb-1 block text-xs font-semibold text-slate-700">
					{data.locale === 'id' ? 'Alasan Pembatalan' : 'Cancellation Reason'}
				</label>
				<input
					id="reason"
					name="reason"
					type="text"
					required
					minlength={2}
					maxlength={200}
					bind:value={cancelReason}
					placeholder={data.locale === 'id' ? 'Contoh: Permintaan penumpang di loket' : 'e.g. Passenger request at counter'}
					class="min-h-[44px] w-full rounded-xl border border-slate-300 px-3 text-sm text-slate-900 focus:border-[#0066CC] focus:outline-none"
				/>
			</div>
			<div>
				<label for="refundChoice" class="mb-1 block text-xs font-semibold text-slate-700">
					{data.locale === 'id' ? 'Kebijakan Refund' : 'Refund Policy'}
				</label>
				<select
					id="refundChoice"
					name="refundChoice"
					class="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-[#0066CC] focus:outline-none"
				>
					<option value="policy">{data.locale === 'id' ? 'Sesuai Persentase Kebijakan' : 'Policy Percentage'}</option>
					<option value="full">{data.locale === 'id' ? 'Refund Penuh (100%)' : 'Full Refund (100%)'}</option>
					<option value="none">{data.locale === 'id' ? 'Tanpa Refund (0%)' : 'No Refund (0%)'}</option>
				</select>
			</div>
			<button
				type="button"
				disabled={submitting}
				onclick={requestCancelConfirm}
				class="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-red-600 px-4 text-sm font-semibold text-white transition-colors hover:bg-red-700"
			>
				<XCircle class="h-4 w-4" aria-hidden="true" />
				{data.locale === 'id' ? 'Proses Pembatalan' : 'Process Cancellation'}
			</button>
		</form>
	{/if}

	{#if data.booking.refundStatus === 'pending'}
		<form
			method="POST"
			action="?/markRefundPaid"
			use:enhance={() => {
				submitting = true;
				return async ({ update }) => {
					submitting = false;
					await update();
				};
			}}
			class="rounded-2xl border border-amber-200 bg-white p-5 shadow-xs space-y-3"
		>
			<h2 class="text-sm font-bold text-amber-800">
				{data.locale === 'id' ? 'Tandai Refund Sudah Dibayarkan' : 'Mark Refund as Paid'}
			</h2>
			<p class="tabular-nums text-sm text-slate-700">
				{data.locale === 'id' ? 'Nominal:' : 'Amount:'}
				<strong>{formatIdr(data.booking.refundAmountIdr, data.locale)}</strong>
			</p>
			<div>
				<label for="refundNote" class="mb-1 block text-xs font-semibold text-slate-700">
					{data.locale === 'id' ? 'Catatan / Ref Transfer Refund' : 'Refund Note / Reference'}
				</label>
				<input
					id="refundNote"
					name="refundNote"
					type="text"
					required
					minlength={2}
					maxlength={200}
					placeholder="Transfer BCA ref #..."
					class="min-h-[44px] w-full rounded-xl border border-slate-300 px-3 text-sm text-slate-900 focus:border-[#0066CC] focus:outline-none"
				/>
			</div>
			<Button type="submit" disabled={submitting} class="!h-auto min-h-[44px] py-2">
				{data.locale === 'id' ? 'Tandai Lunas' : 'Mark Paid'}
			</Button>
		</form>
	{/if}

	<ConfirmDialog
		opened={showCancelConfirm}
		locale={data.locale}
		title={data.locale === 'id' ? 'Konfirmasi Pembatalan Pesanan' : 'Confirm Booking Cancellation'}
		message={data.locale === 'id'
			? `Batalkan pesanan ${data.booking.bookingCode}? Kursi akan langsung dilepas kembali ke publik.`
			: `Cancel booking ${data.booking.bookingCode}? Seats will be released back to public inventory immediately.`}
		onConfirm={confirmCancellation}
		onCancel={() => (showCancelConfirm = false)}
	/>
</StaffShell>

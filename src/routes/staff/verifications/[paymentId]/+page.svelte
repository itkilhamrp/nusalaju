<!-- Copyright (C) 2026 Transport Reservation Contributors -->
<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->

<script lang="ts">
	import { enhance } from '$app/forms';
	import { Button } from 'konsta/svelte';
	import {
		AlertCircle,
		ArrowLeft,
		CheckCircle2,
		ExternalLink,
		XCircle
	} from '@lucide/svelte';
	import { t } from '#lib/i18n/index.ts';
	import { formatIdr } from '#lib/domain/pricing.ts';
	import { formatZonedDateTime } from '#lib/domain/time.ts';
	import StaffShell from '#lib/components/staff/StaffShell.svelte';
	import CopyCodeButton from '#lib/components/ui/CopyCodeButton.svelte';
	import StatusBadge from '#lib/components/ui/StatusBadge.svelte';
	import TransportModeLabel from '#lib/components/ui/TransportModeLabel.svelte';

	let { data, form } = $props();
	let submitting = $state(false);
	let rejectReason = $state('');

	const quickRejectReasons = $derived(
		data.locale === 'id'
			? [
					'Nominal transfer tidak sesuai total tagihan',
					'Foto bukti transfer buram / tidak terbaca',
					'Dana belum masuk pada mutasi rekening',
					'Rekening tujuan transfer salah'
				]
			: [
					'Transfer amount does not match total due',
					'Transfer proof image is blurry / unreadable',
					'Funds not yet received on bank statement',
					'Incorrect destination bank account'
				]
	);
</script>

<svelte:head>
	<title>{data.locale === 'id' ? 'Verifikasi' : 'Verify'} {data.booking.bookingCode} — {t(data.locale, 'app.name')}</title>
</svelte:head>

<StaffShell
	locale={data.locale}
	activePath="/staff/verifications"
	title={`${data.locale === 'id' ? 'Verifikasi Bukti Transfer' : 'Verify Transfer Proof'} · ${data.booking.bookingCode}`}
	subtitle={`${data.booking.trip.originStation.code} → ${data.booking.trip.destinationStation.code}`}
	userRole={data.user?.role}
>
	{#snippet headerAction()}
		<a
			href="/staff/verifications"
			class="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 no-underline transition-colors hover:bg-slate-50"
		>
			<ArrowLeft class="h-4 w-4" aria-hidden="true" />
			<span>{data.locale === 'id' ? 'Kembali ke Antrean' : 'Back to Queue'}</span>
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

	<div class="grid gap-5 lg:grid-cols-12">
		<!-- Left: Proof Image -->
		<div class="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-6 space-y-3">
			<div class="flex items-center justify-between gap-2">
				<h2 class="text-base font-bold text-slate-900">
					{data.locale === 'id' ? 'Bukti Transfer' : 'Transfer Proof'}
				</h2>
				{#if data.payment.proofFileName}
					<a
						href={`/payments/${data.payment.id}/proof`}
						target="_blank"
						rel="noopener noreferrer"
						class="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-slate-200 px-2.5 text-xs font-semibold text-[#0066CC] no-underline hover:bg-slate-50"
					>
						<ExternalLink class="h-3.5 w-3.5" aria-hidden="true" />
						<span>{data.locale === 'id' ? 'Buka Gambar Penuh' : 'Open Full Image'}</span>
					</a>
				{/if}
			</div>

			{#if data.payment.proofFileName}
				<img
					src={`/payments/${data.payment.id}/proof`}
					alt={data.locale === 'id' ? 'Bukti pembayaran transfer bank' : 'Bank transfer payment proof'}
					loading="lazy"
					decoding="async"
					class="max-h-[520px] w-full rounded-xl border border-slate-200 bg-slate-50 object-contain"
				/>
			{:else}
				<p class="rounded-xl bg-slate-50 p-4 text-sm text-slate-600">
					{data.locale === 'id' ? 'Belum ada gambar bukti.' : 'No proof image uploaded.'}
				</p>
			{/if}
		</div>

		<!-- Right: Booking Details + Approve / Reject -->
		<div class="space-y-4 lg:col-span-6">
			<div class="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3 text-sm">
				<div class="flex items-center justify-between gap-2">
					<CopyCodeButton code={data.booking.bookingCode} locale={data.locale} label="kode booking" size="md" />
					<StatusBadge status={data.booking.status} locale={data.locale} />
				</div>

				<div class="space-y-1">
					<p class="font-semibold text-slate-900">
						{data.booking.contactName} · <span class="font-normal text-slate-600">{data.booking.contactPhone}</span>
					</p>
					<TransportModeLabel
						mode={data.booking.trip.vehicle.transportMode}
						locale={data.locale}
						vehicleName={data.booking.trip.vehicle.name}
					/>
					<p class="text-slate-600">
						{data.booking.trip.originStation.code} → {data.booking.trip.destinationStation.code} ·
						{formatZonedDateTime(data.booking.trip.departureAt, data.timeZone, data.locale)}
					</p>
				</div>

				<div class="rounded-xl bg-slate-50 p-3.5">
					<p class="text-xs font-medium text-slate-600">
						{data.locale === 'id' ? 'Nominal yang harus diterima' : 'Expected Amount'}
					</p>
					<p class="tabular-nums text-2xl font-bold text-[#0066CC]">
						{formatIdr(data.payment.amountIdr, data.locale)}
					</p>
				</div>

				<!-- Passengers & Seats -->
				{#if data.booking.seats.length > 0}
					<div class="border-t border-slate-100 pt-3">
						<p class="mb-2 text-xs font-semibold text-slate-700">
							{data.locale === 'id' ? 'Penumpang & Kursi' : 'Passengers & Seats'} ({data.booking.seats.length})
						</p>
						<div class="space-y-1.5">
							{#each data.booking.seats as seat (seat.id)}
								<div class="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-1.5 text-xs">
									<span class="font-medium text-slate-900">
										<span class="font-mono font-bold text-[#0066CC]">{seat.seatLabel}</span>
										· {seat.passengerName}
									</span>
									<span class="tabular-nums text-slate-600">{formatIdr(seat.priceIdr, data.locale)}</span>
								</div>
							{/each}
						</div>
					</div>
				{/if}
			</div>

			{#if data.payment.status === 'pending'}
				<form
					method="POST"
					action="?/verify"
					use:enhance={() => {
						submitting = true;
						return async ({ update }) => {
							submitting = false;
							await update();
						};
					}}
					class="rounded-2xl border border-emerald-200 bg-white p-5 shadow-xs space-y-4"
				>
					<label class="flex cursor-pointer items-start gap-2.5 text-sm text-slate-800">
						<input
							type="checkbox"
							name="confirmReceived"
							required
							class="mt-1 h-4 w-4 rounded border-slate-300 text-[#0066CC]"
						/>
						<span>
							{data.locale === 'id'
								? 'Saya sudah memeriksa mutasi rekening bank dan dana telah masuk sesuai nominal di atas.'
								: 'I have checked our bank statement and confirmed the exact amount was received.'}
						</span>
					</label>
					<Button
						type="submit"
						large
						disabled={submitting}
						class="!h-auto min-h-[44px] w-full gap-2 py-2.5 !bg-emerald-700"
					>
						<CheckCircle2 class="mr-2 h-4 w-4" aria-hidden="true" />
						{data.locale === 'id' ? 'Setujui & Terbitkan E-Ticket' : 'Approve & Issue E-Ticket'}
					</Button>
				</form>

				<form
					method="POST"
					action="?/reject"
					use:enhance={() => {
						submitting = true;
						return async ({ update }) => {
							submitting = false;
							await update();
						};
					}}
					class="rounded-2xl border border-red-200 bg-white p-5 shadow-xs space-y-3"
				>
					<label for="reason" class="block text-xs font-semibold text-red-700">
						{data.locale === 'id' ? 'Tolak Bukti (Alasan wajib diisi)' : 'Reject Proof (Reason required)'}
					</label>

					<!-- Quick Reject Reason Chips -->
					<div class="flex flex-wrap gap-1.5">
						{#each quickRejectReasons as chip (chip)}
							<button
								type="button"
								onclick={() => (rejectReason = chip)}
								class="rounded-full border border-red-200 bg-red-50 px-2.5 py-1 text-[11px] font-medium text-red-800 transition-colors hover:bg-red-100"
							>
								{chip}
							</button>
						{/each}
					</div>

					<input
						id="reason"
						name="reason"
						type="text"
						required
						minlength={2}
						maxlength={200}
						bind:value={rejectReason}
						placeholder={data.locale === 'id'
							? 'Contoh: Nominal transfer kurang / gambar buram'
							: 'e.g. Amount mismatch / blurry image'}
						class="min-h-[44px] w-full rounded-xl border border-red-300 px-3 text-sm text-slate-900 focus:border-red-600 focus:outline-none"
					/>
					<button
						type="submit"
						disabled={submitting}
						class="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-red-300 bg-red-50 px-4 text-sm font-semibold text-red-700 transition-colors hover:bg-red-100"
					>
						<XCircle class="h-4 w-4" aria-hidden="true" />
						{data.locale === 'id'
							? 'Tolak & Kembalikan ke Menunggu Bayar'
							: 'Reject & Return to Awaiting Payment'}
					</button>
				</form>
			{/if}
		</div>
	</div>
</StaffShell>

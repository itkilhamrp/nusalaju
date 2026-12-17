<!-- Copyright (C) 2026 Transport Reservation Contributors -->
<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->

<script lang="ts">
	import { enhance } from '$app/forms';
	import { Block, Button } from 'konsta/svelte';
	import {
		AlertCircle,
		ArrowLeft,
		Building2,
		Check,
		CheckCircle2,
		Copy,
		Headphones,
		Ticket,
		Upload,
		XCircle
	} from '@lucide/svelte';
	import { t } from '#lib/i18n/index.ts';
	import { formatIdr } from '#lib/domain/pricing.ts';
	import { formatZonedDateTime } from '#lib/domain/time.ts';
	import BookingStepper from '#lib/components/booking/BookingStepper.svelte';
	import CopyCodeButton from '#lib/components/ui/CopyCodeButton.svelte';
	import StatusBadge from '#lib/components/ui/StatusBadge.svelte';
	import CountdownTimer from '#lib/components/booking/CountdownTimer.svelte';
	import ConfirmDialog from '#lib/components/ui/ConfirmDialog.svelte';
	import TransportModeLabel from '#lib/components/ui/TransportModeLabel.svelte';

	let { data, form } = $props();
	let uploading = $state(false);
	let cancelling = $state(false);
	let showCancelDialog = $state(false);
	let cancelFormEl: HTMLFormElement | undefined = $state();
	let copiedField = $state<'account' | 'amount' | null>(null);
	let previewUrl = $state<string | null>(null);
	let selectedFileName = $state<string | null>(null);
	let nowMs = $state(0);

	$effect(() => {
		nowMs = data.serverNow;
		const timer = setInterval(() => {
			nowMs = Date.now();
		}, 1000);
		return () => clearInterval(timer);
	});

	$effect(() => {
		const url = previewUrl;
		return () => {
			if (url) URL.revokeObjectURL(url);
		};
	});

	const latestPayment = $derived(data.booking.payments[0] ?? null);
	const isHoldExpired = $derived(
		Boolean(
			data.booking.status === 'pending_payment' &&
				data.booking.expiresAt &&
				new Date(data.booking.expiresAt).getTime() <= nowMs
		)
	);
	const canUpload = $derived(
		data.isOwner && data.booking.status === 'pending_payment' && !isHoldExpired
	);
	const canCancel = $derived(
		data.isOwner &&
			(data.booking.status === 'pending_payment' ||
				data.booking.status === 'awaiting_verification' ||
				(data.booking.status === 'confirmed' && data.refundPreview.eligible))
	);

	async function copyText(text: string, field: 'account' | 'amount') {
		try {
			await navigator.clipboard.writeText(text);
			copiedField = field;
			setTimeout(() => {
				if (copiedField === field) copiedField = null;
			}, 2000);
		} catch {
			// Ignore clipboard permission errors
		}
	}

	function handleFileChange(event: Event) {
		const input = event.currentTarget as HTMLInputElement;
		const file = input.files?.[0];
		if (previewUrl) {
			URL.revokeObjectURL(previewUrl);
			previewUrl = null;
		}
		if (file) {
			selectedFileName = file.name;
			previewUrl = URL.createObjectURL(file);
		} else {
			selectedFileName = null;
		}
	}
</script>

<svelte:head>
	<title>{data.booking.bookingCode} — {t(data.locale, 'app.name')}</title>
</svelte:head>

<div class="mx-auto max-w-3xl py-4">
	<Block class="!my-0 space-y-5">
		<a
			href="/bookings"
			class="inline-flex min-h-[40px] items-center gap-1.5 text-sm font-medium text-brand-primary no-underline hover:underline"
		>
			<ArrowLeft class="h-4 w-4" aria-hidden="true" />
			{t(data.locale, 'nav.bookings')}
		</a>

		<BookingStepper currentStep={4} locale={data.locale} />

		{#if form?.errorCode}
			<div
				role="alert"
				class="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
			>
				<AlertCircle class="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
				<span>{t(data.locale, `error.${form.errorCode}`)}</span>
			</div>
		{/if}

		{#if form?.uploaded}
			<div class="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
				<CheckCircle2 class="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
				<span>{t(data.locale, 'booking.proofUploadedBanner')}</span>
			</div>
		{/if}

		{#if data.booking.status === 'confirmed'}
			<div class="flex flex-col gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-5 sm:flex-row sm:items-center sm:justify-between">
				<div class="flex items-start gap-3">
					<CheckCircle2 class="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" aria-hidden="true" />
					<div>
						<p class="font-semibold text-emerald-900">{t(data.locale, 'booking.confirmedHeadline')}</p>
						<p class="text-xs text-emerald-800">{t(data.locale, 'booking.confirmedSubtext')}</p>
					</div>
				</div>
				<a
					href={`/bookings/${data.booking.bookingCode}/ticket`}
					class="interactive-transition inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl bg-emerald-700 px-5 text-sm font-semibold text-white no-underline hover:bg-emerald-800"
				>
					<Ticket class="h-4 w-4" aria-hidden="true" />
					{t(data.locale, 'booking.viewTicket')}
				</a>
			</div>
		{/if}

		<div class="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
			<div class="flex flex-wrap items-start justify-between gap-3">
				<div>
					<p class="text-xs font-medium text-slate-500">{t(data.locale, 'booking.code')}</p>
					<h1 class="mt-1">
						<CopyCodeButton code={data.booking.bookingCode} locale={data.locale} label="kode booking" size="lg" />
					</h1>
				</div>
				<div class="flex flex-col items-end gap-1.5">
					<StatusBadge status={data.booking.status} locale={data.locale} />
					{#if data.booking.status === 'pending_payment' && data.booking.expiresAt && !isHoldExpired}
						<CountdownTimer expiresAtIso={data.booking.expiresAt} locale={data.locale} serverNow={data.serverNow} />
					{/if}
				</div>
			</div>

			{#if data.booking.status !== 'cancelled' && data.booking.status !== 'expired'}
				<ol class="grid grid-cols-3 gap-2 border-t border-slate-100 pt-4 text-xs">
					<li class="flex items-center gap-1.5 font-medium text-emerald-700">
						<CheckCircle2 class="h-4 w-4 shrink-0" aria-hidden="true" />
						<span>{t(data.locale, 'booking.timelineCreated')}</span>
					</li>
					<li
						class="flex items-center gap-1.5 {data.booking.status === 'confirmed'
							? 'font-medium text-emerald-700'
							: data.booking.status === 'awaiting_verification'
								? 'font-semibold text-[#0066CC]'
								: 'text-slate-600'}"
					>
						<CheckCircle2 class="h-4 w-4 shrink-0" aria-hidden="true" />
						<span>{t(data.locale, 'booking.timelineVerify')}</span>
					</li>
					<li
						class="flex items-center gap-1.5 {data.booking.status === 'confirmed'
							? 'font-semibold text-emerald-700'
							: 'text-slate-600'}"
					>
						<Ticket class="h-4 w-4 shrink-0" aria-hidden="true" />
						<span>{t(data.locale, 'booking.timelineTicket')}</span>
					</li>
				</ol>
			{/if}

			<div class="grid gap-3 border-t border-slate-100 pt-4 sm:grid-cols-2">
				<div>
					<p class="text-xs text-slate-500">{t(data.locale, 'booking.route')}</p>
					<p class="text-sm font-semibold text-slate-900">
						{data.booking.trip.originStation.name} ({data.booking.trip.originStation.code}) →
						{data.booking.trip.destinationStation.name} ({data.booking.trip.destinationStation.code})
					</p>
					<div class="mt-1"><TransportModeLabel mode={data.booking.trip.vehicle.transportMode} locale={data.locale} vehicleName={data.booking.trip.vehicle.name} /></div>
				</div>
				<div>
					<p class="text-xs text-slate-500">{t(data.locale, 'trip.departure')}</p>
					<p class="tabular-nums text-sm font-semibold text-slate-900">
						{formatZonedDateTime(data.booking.trip.departureAt, data.timeZone, data.locale)}
					</p>
					<p class="text-xs text-slate-500">{data.timeZone}</p>
				</div>
			</div>
		</div>

		<div class="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
			<h2 class="text-sm font-bold text-slate-900">
				{data.locale === 'id' ? 'Daftar Penumpang & Kursi' : 'Passengers & Seats'}
			</h2>
			<div class="divide-y divide-slate-100">
				{#each data.booking.seats as s (s.id)}
					<div class="flex items-center justify-between py-2.5 text-sm">
						<div>
							<p class="font-semibold text-slate-900">{s.passengerName}</p>
							<p class="text-xs text-slate-500">
								{data.locale === 'id' ? 'Kursi' : 'Seat'}
								<span class="font-mono font-bold text-slate-800">{s.seatLabel}</span> ·
								{t(data.locale, `seatClass.${s.seatClass}`)}
							</p>
						</div>
						<span class="tabular-nums font-semibold text-slate-900">
							{formatIdr(s.priceIdr, data.locale)}
						</span>
					</div>
				{/each}
			</div>
			<div class="flex items-center justify-between border-t border-slate-200 pt-3">
				<span class="text-sm font-bold text-slate-900">Total</span>
				<span class="tabular-nums text-lg font-bold text-slate-900">
					{formatIdr(data.booking.totalAmountIdr, data.locale)}
				</span>
			</div>
		</div>

		{#if isHoldExpired || data.booking.status === 'expired'}
			<div class="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900 space-y-3">
				<p class="font-semibold">{t(data.locale, 'booking.expiredHeadline')}</p>
				<p>{t(data.locale, 'booking.expiredSubtext')}</p>
				<a
					href="/"
					class="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[#0066CC] px-4 text-sm font-semibold text-white no-underline"
				>
					{t(data.locale, 'booking.searchAgain')}
				</a>
			</div>
		{/if}

		{#if data.booking.status === 'pending_payment' && !isHoldExpired}
			<div class="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
				<div class="flex items-center gap-2">
					<Building2 class="h-5 w-5 text-brand-primary" aria-hidden="true" />
					<h2 class="text-base font-bold text-slate-900">
						{data.locale === 'id' ? 'Instruksi Transfer Bank' : 'Bank Transfer Instructions'}
					</h2>
				</div>

				{#if !data.bankConfigured}
					<div class="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-sm text-amber-800">
						{data.locale === 'id'
							? 'Rekening bank operator belum dikonfigurasi oleh admin.'
							: 'Operator bank account has not been configured by admin yet.'}
					</div>
				{:else}
					<div class="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm space-y-2.5">
						<div class="flex items-center justify-between gap-2">
							<span class="text-slate-500">Bank</span>
							<strong class="text-slate-900">{data.settings.bank_name}</strong>
						</div>
						<div class="flex items-center justify-between gap-2">
							<span class="text-slate-500">{data.locale === 'id' ? 'No. Rekening' : 'Account No.'}</span>
							<div class="flex items-center gap-2">
								<strong class="font-mono text-slate-900">{data.settings.bank_account_number}</strong>
								<button
									type="button"
									onclick={() => copyText(data.settings.bank_account_number, 'account')}
									class="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
								>
									{#if copiedField === 'account'}
										<Check class="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
										<span class="text-emerald-700">{t(data.locale, 'common.copied')}</span>
									{:else}
										<Copy class="h-3.5 w-3.5" aria-hidden="true" />
										<span>{t(data.locale, 'common.copy')}</span>
									{/if}
								</button>
							</div>
						</div>
						<div class="flex items-center justify-between gap-2">
							<span class="text-slate-500">{data.locale === 'id' ? 'Atas Nama' : 'Account Holder'}</span>
							<strong class="text-slate-900">{data.settings.bank_account_holder}</strong>
						</div>
						<div class="flex items-center justify-between gap-2 border-t border-slate-200 pt-2.5">
							<span class="text-slate-500">{data.locale === 'id' ? 'Nominal Transfer' : 'Exact Amount'}</span>
							<div class="flex items-center gap-2">
								<strong class="tabular-nums font-bold text-brand-primary">
									{formatIdr(data.booking.totalAmountIdr, data.locale)}
								</strong>
								<button
									type="button"
									onclick={() => copyText(String(data.booking.totalAmountIdr), 'amount')}
									class="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
								>
									{#if copiedField === 'amount'}
										<Check class="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
										<span class="text-emerald-700">{t(data.locale, 'common.copied')}</span>
									{:else}
										<Copy class="h-3.5 w-3.5" aria-hidden="true" />
										<span>{t(data.locale, 'common.copy')}</span>
									{/if}
								</button>
							</div>
						</div>
					</div>
				{/if}

				{#if latestPayment?.status === 'rejected' && latestPayment.rejectReason}
					<div class="rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-700">
						<strong>{data.locale === 'id' ? 'Bukti sebelumnya ditolak:' : 'Previous proof rejected:'}</strong>
						{latestPayment.rejectReason}
					</div>
				{/if}

				{#if canUpload}
					<form
						method="POST"
						action="?/uploadProof"
						enctype="multipart/form-data"
						use:enhance={() => {
							uploading = true;
							return async ({ update }) => {
								uploading = false;
								await update();
							};
						}}
						class="space-y-3"
					>
						<div>
							<label for="proof" class="mb-1.5 block text-xs font-semibold text-slate-700">
								{t(data.locale, 'booking.uploadProofLabel')}
							</label>
							<input
								id="proof"
								name="proof"
								type="file"
								accept="image/jpeg,image/png,image/webp"
								required
								onchange={handleFileChange}
								class="block w-full rounded-xl border border-slate-300 bg-white p-2 text-sm text-slate-700 file:mr-3 file:rounded-lg file:border-0 file:bg-brand-primary/10 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-brand-primary"
							/>
							<p class="mt-1 text-xs text-slate-500">
								{t(data.locale, 'booking.uploadWebpHint')}
							</p>
						</div>

						{#if previewUrl}
							<div class="rounded-xl border border-slate-200 bg-slate-50 p-3">
								<p class="mb-2 text-xs font-medium text-slate-600">
									{t(data.locale, 'booking.previewTitle')}: {selectedFileName}
								</p>
								<img
									src={previewUrl}
									alt={t(data.locale, 'booking.previewTitle')}
									class="max-h-64 rounded-lg border border-slate-200 object-contain"
								/>
							</div>
						{/if}

						<Button type="submit" large disabled={uploading} class="w-full !h-auto min-h-[46px] py-2.5 gap-2">
							<Upload class="h-4 w-4 shrink-0" aria-hidden="true" />
							{uploading
								? t(data.locale, 'common.loading')
								: data.locale === 'id'
									? 'Kirim Bukti Pembayaran'
									: 'Upload Payment Proof'}
						</Button>
					</form>
				{/if}
			</div>
		{/if}

		{#if data.booking.status === 'awaiting_verification'}
			<div class="rounded-2xl border border-sky-200 bg-sky-50 p-5 text-sm text-sky-900 space-y-3">
				<p class="font-semibold">{t(data.locale, 'booking.verifyingHeadline')}</p>
				<p>{t(data.locale, 'booking.verifyingSubtext')}</p>
				{#if latestPayment?.proofFileName}
					<div class="pt-1">
						<p class="mb-2 text-xs font-semibold text-sky-900">
							{t(data.locale, 'booking.uploadedProofLabel')}
						</p>
						<img
							src={`/payments/${latestPayment.id}/proof`}
							alt={t(data.locale, 'booking.uploadedProofLabel')}
							loading="lazy"
							decoding="async"
							class="max-h-72 rounded-xl border border-sky-200 bg-white object-contain"
						/>
					</div>
				{/if}
			</div>
		{/if}

		{#if data.booking.status === 'cancelled'}
			<div class="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-1.5 text-sm">
				<h2 class="font-bold text-slate-900">
					{data.locale === 'id' ? 'Informasi Pembatalan & Refund' : 'Cancellation & Refund Info'}
				</h2>
				{#if data.booking.cancelReason}
					<p class="text-slate-600">{data.locale === 'id' ? 'Alasan:' : 'Reason:'} {data.booking.cancelReason}</p>
				{/if}
				<p class="text-slate-600">
					Status Refund: <strong class="uppercase">{data.booking.refundStatus}</strong>
					{#if data.booking.refundAmountIdr > 0}
						· <span class="tabular-nums font-semibold">{formatIdr(data.booking.refundAmountIdr, data.locale)}</span>
					{/if}
				</p>
			</div>
		{/if}

		{#if canCancel}
			<form
				bind:this={cancelFormEl}
				method="POST"
				action="?/cancel"
				use:enhance={() => {
					cancelling = true;
					return async ({ update }) => {
						cancelling = false;
						await update();
					};
				}}
			>
				<button
					type="button"
					disabled={cancelling}
					onclick={() => (showCancelDialog = true)}
					class="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 text-sm font-semibold text-red-700 hover:bg-red-100"
				>
					<XCircle class="h-4 w-4" aria-hidden="true" />
					{data.locale === 'id' ? 'Batalkan Pesanan' : 'Cancel Booking'}
				</button>
			</form>

			<ConfirmDialog
				opened={showCancelDialog}
				title={data.locale === 'id' ? 'Batalkan Pesanan?' : 'Cancel Booking?'}
				message={data.booking.status === 'confirmed'
					? data.locale === 'id'
						? `Pesanan akan dibatalkan dengan estimasi refund ${formatIdr(data.refundPreview.refundAmountIdr, data.locale)} (${data.settings.refund_percent}%). Lanjutkan?`
						: `This booking will be cancelled with an estimated refund of ${formatIdr(data.refundPreview.refundAmountIdr, data.locale)} (${data.settings.refund_percent}%). Continue?`
					: data.locale === 'id'
						? 'Kursi yang ditahan akan segera dilepaskan. Lanjutkan?'
						: 'Held seats will be released immediately. Continue?'}
				locale={data.locale}
				onConfirm={() => {
					showCancelDialog = false;
					cancelFormEl?.requestSubmit();
				}}
				onCancel={() => (showCancelDialog = false)}
			/>
		{/if}

		{#if data.isOwner}
			<div class="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:flex-row sm:items-center sm:justify-between">
				<div class="flex items-start gap-3">
					<div class="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#0066CC]">
						<Headphones class="h-4.5 w-4.5" aria-hidden="true" />
					</div>
					<div>
						<p class="text-sm font-bold text-slate-900">{t(data.locale, 'booking.needHelp')}</p>
						<p class="text-xs text-[#52525B]">{t(data.locale, 'booking.needHelpSubtext')}</p>
					</div>
				</div>
				<a
					href={`/support?booking=${encodeURIComponent(data.booking.bookingCode)}`}
					class="interactive-transition inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 rounded-xl border border-[#0066CC] bg-[#EFF6FF] px-4 text-xs font-semibold text-[#004C99] no-underline hover:bg-[#DBEAFE]"
				>
					<Headphones class="h-3.5 w-3.5" aria-hidden="true" />
					<span>{t(data.locale, 'nav.support')}</span>
				</a>
			</div>
		{/if}
	</Block>
</div>

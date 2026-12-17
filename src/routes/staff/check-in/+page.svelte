<!-- Copyright (C) 2026 Transport Reservation Contributors -->
<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->

<script lang="ts">
	import { enhance } from '$app/forms';
	import { onMount } from 'svelte';
	import { Button } from 'konsta/svelte';
	import { AlertCircle, CheckCircle2, ClipboardPaste, QrCode, Users } from '@lucide/svelte';
	import { t } from '#lib/i18n/index.ts';
	import { formatZonedDateTime, formatZonedTime } from '#lib/domain/time.ts';
	import StaffShell from '#lib/components/staff/StaffShell.svelte';
	import QrCameraScanner from '#lib/components/staff/QrCameraScanner.svelte';
	import CopyCodeButton from '#lib/components/ui/CopyCodeButton.svelte';
	import StatusBadge from '#lib/components/ui/StatusBadge.svelte';
	import TransportModeLabel from '#lib/components/ui/TransportModeLabel.svelte';

	let { data, form } = $props();
	let ticketCode = $state('');
	let submitting = $state(false);
	let pasteError = $state<string | null>(null);
	let formEl: HTMLFormElement | undefined = $state();
	let inputEl: HTMLInputElement | undefined = $state();

	const activeBookingLookup = $derived(form?.bookingLookup ?? data.initialBookingLookup ?? null);

	$effect(() => {
		if (data.prefilledCode && !ticketCode) {
			ticketCode = data.prefilledCode;
		}
	});

	onMount(() => {
		inputEl?.focus();
	});

	function handleQrDetected(rawCode: string) {
		ticketCode = rawCode.trim().toUpperCase();
		setTimeout(() => {
			formEl?.requestSubmit();
		}, 40);
	}

	async function pasteFromClipboard() {
		pasteError = null;
		if (typeof navigator === 'undefined' || !navigator.clipboard?.readText) {
			pasteError =
				data.locale === 'id'
					? 'Browser tidak mengizinkan baca clipboard otomatis. Gunakan Ctrl+V di kotak input.'
					: 'Browser blocked automatic clipboard read. Press Ctrl+V in the input box.';
			inputEl?.focus();
			return;
		}
		try {
			const clip = (await navigator.clipboard.readText()).trim().toUpperCase();
			if (!clip) {
				pasteError =
					data.locale === 'id'
						? 'Clipboard kosong. Salin kode tiket atau kode booking terlebih dahulu.'
						: 'Clipboard is empty. Copy a ticket or booking code first.';
				return;
			}
			ticketCode = clip;
			inputEl?.focus();
		} catch {
			pasteError =
				data.locale === 'id'
					? 'Izin clipboard ditolak browser. Tekan Ctrl+V langsung pada kolom input.'
					: 'Clipboard permission denied. Press Ctrl+V directly in the input field.';
			inputEl?.focus();
		}
	}
</script>

<svelte:head>
	<title>Check-In — {t(data.locale, 'app.name')}</title>
</svelte:head>

<StaffShell
	locale={data.locale}
	activePath="/staff/check-in"
	title={data.locale === 'id' ? 'Check-In Penumpang' : 'Passenger Check-In'}
	subtitle={t(data.locale, 'checkin.subtitle')}
	userRole={data.user?.role}
>
	<div class="grid gap-5 lg:grid-cols-12">
		<!-- Main Check-In Scanner / Lookup Panel -->
		<div class="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-5 lg:col-span-7">
			<div class="flex items-center gap-3">
				<div class="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-700">
					<QrCode class="h-5 w-5" aria-hidden="true" />
				</div>
				<div>
					<h2 class="text-base font-bold text-slate-900">
						{data.locale === 'id' ? 'Scan QR / Input Kode Tiket' : 'Scan QR / Enter Ticket Code'}
					</h2>
					<p class="text-xs text-slate-600">
						{data.locale === 'id'
							? 'Pindai QR via kamera desktop/HP atau tempel kode tiket (12 karakter) / kode booking (8 karakter).'
							: 'Scan QR via desktop/mobile camera or paste a ticket code (12 chars) / booking code (8 chars).'}
					</p>
				</div>
			</div>

			{#if form?.checkIn}
				<div class="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900 space-y-1.5">
					<div class="flex items-center gap-2 font-bold text-emerald-700">
						<CheckCircle2 class="h-5 w-5" aria-hidden="true" />
						<span>{data.locale === 'id' ? 'Check-In Berhasil' : 'Check-In Successful'}</span>
					</div>
					<p>
						<strong>{form.checkIn.passengerName}</strong> ·
						{data.locale === 'id' ? 'Kursi' : 'Seat'}
						<span class="font-mono font-bold">{form.checkIn.seatLabel}</span>
					</p>
					<p class="text-xs text-emerald-800">
						{form.checkIn.routeLabel} · {formatZonedDateTime(form.checkIn.departureAt, data.timeZone, data.locale)}
					</p>
					<div class="pt-0.5">
						<CopyCodeButton code={form.checkIn.ticketCode} locale={data.locale} label="kode tiket" size="xs" />
					</div>
				</div>
			{/if}

			{#if form?.errorCode}
				<div
					role="alert"
					class="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
				>
					<AlertCircle class="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
					<span>{t(data.locale, `error.${form.errorCode}`)}</span>
				</div>
			{/if}

			{#if pasteError}
				<div
					role="status"
					class="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900"
				>
					<AlertCircle class="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
					<span>{pasteError}</span>
				</div>
			{/if}

			<form
				bind:this={formEl}
				method="POST"
				use:enhance={() => {
					submitting = true;
					pasteError = null;
					return async ({ update }) => {
						submitting = false;
						ticketCode = '';
						await update();
						inputEl?.focus();
					};
				}}
				class="space-y-3"
			>
				<div>
					<label for="ticketCode" class="mb-1 block text-xs font-semibold text-slate-700">
						{t(data.locale, 'checkin.inputLabel')}
					</label>
					<div class="flex gap-2">
						<input
							bind:this={inputEl}
							id="ticketCode"
							name="ticketCode"
							type="text"
							required
							bind:value={ticketCode}
							oninput={() => (ticketCode = ticketCode.trimStart().toUpperCase())}
							placeholder={t(data.locale, 'checkin.inputPlaceholder')}
							autocomplete="off"
							class="min-h-[44px] flex-1 rounded-xl border border-slate-300 px-3.5 font-mono text-sm uppercase text-slate-900 focus:border-[#0066CC] focus:outline-none"
						/>
						<button
							type="button"
							onclick={pasteFromClipboard}
							title={data.locale === 'id' ? 'Tempel kode dari clipboard' : 'Paste code from clipboard'}
							class="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl border border-slate-300 bg-slate-50 px-3.5 text-xs font-semibold text-slate-800 transition-colors hover:border-[#0066CC] hover:bg-[#EFF6FF] hover:text-[#004C99]"
						>
							<ClipboardPaste class="h-4 w-4" aria-hidden="true" />
							<span>{data.locale === 'id' ? 'Tempel' : 'Paste'}</span>
						</button>
					</div>
				</div>

				<Button type="submit" large disabled={submitting} class="!h-auto min-h-[46px] w-full py-2.5">
					{submitting ? t(data.locale, 'common.loading') : t(data.locale, 'checkin.submitButton')}
				</Button>
			</form>

			{#if activeBookingLookup}
				{@const b = activeBookingLookup}
				<div class="rounded-2xl border border-slate-200 bg-slate-50 p-4 space-y-3">
					<div class="flex flex-wrap items-center justify-between gap-2">
						<div class="space-y-1">
							<CopyCodeButton code={b.bookingCode} locale={data.locale} label="kode booking" size="sm" />
							<TransportModeLabel
								mode={b.trip.vehicle.transportMode}
								locale={data.locale}
								vehicleName={b.trip.vehicle.name}
							/>
						</div>
						<StatusBadge status={b.status} locale={data.locale} />
					</div>

					<p class="text-xs text-slate-600">
						{b.trip.originStation.city} ({b.trip.originStation.code}) → {b.trip.destinationStation.city} ({b.trip.destinationStation.code}) ·
						{formatZonedDateTime(b.trip.departureAt, data.timeZone, data.locale)}
					</p>

					{#if b.status !== 'confirmed'}
						<p class="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
							{t(data.locale, 'checkin.bookingNotConfirmed')}
						</p>
					{:else}
						<div class="space-y-2">
							{#each b.seats as seat (seat.id)}
								<div class="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5">
									<div class="space-y-1">
										<p class="text-sm font-semibold text-slate-900">
											{seat.passengerName}
											<span class="ml-1 font-mono text-xs text-[#0066CC]">({seat.seatLabel})</span>
										</p>
										{#if seat.ticketCode}
											<CopyCodeButton code={seat.ticketCode} locale={data.locale} label="kode tiket" size="xs" />
										{/if}
									</div>
									{#if seat.checkedInAt}
										<span class="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
											<CheckCircle2 class="h-4 w-4" aria-hidden="true" />
											{t(data.locale, 'checkin.alreadyBoarded')}
										</span>
									{:else if seat.ticketCode}
										<form method="POST" use:enhance>
											<input type="hidden" name="ticketCode" value={seat.ticketCode} />
											<Button type="submit" class="!h-auto min-h-[38px] px-4 py-1.5 text-xs">
												Check-In
											</Button>
										</form>
									{/if}
								</div>
							{/each}
						</div>
					{/if}
				</div>
			{/if}

			<!-- Modular Desktop & Mobile Camera QR Scanner -->
			<QrCameraScanner locale={data.locale} onDetected={handleQrDetected} />
		</div>

		<!-- Right Column: Quick Access Today's Manifests (Desktop Operations Shortcut) -->
		<aside class="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3 lg:col-span-5">
			<div class="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
				<div>
					<h2 class="text-sm font-bold text-slate-900">
						{data.locale === 'id' ? 'Manifest Keberangkatan Hari Ini' : "Today's Departure Manifests"}
					</h2>
					<p class="text-xs text-slate-600">
						{data.locale === 'id'
							? 'Penumpang lupa kode? Buka manifest untuk check-in 1-klik.'
							: 'Passenger forgot code? Open manifest for 1-click check-in.'}
					</p>
				</div>
				<span class="tabular-nums rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-bold text-slate-700">
					{data.todayTrips.length}
				</span>
			</div>

			{#if data.todayTrips.length === 0}
				<p class="py-4 text-center text-xs text-slate-600">
					{data.locale === 'id' ? 'Tidak ada keberangkatan terjadwal hari ini.' : 'No departures scheduled today.'}
				</p>
			{:else}
				<div class="divide-y divide-slate-100">
					{#each data.todayTrips as trip (trip.id)}
						<div class="flex items-center justify-between gap-3 py-2.5">
							<div class="min-w-0">
								<p class="truncate text-xs font-bold text-slate-900">
									<span class="tabular-nums text-[#0066CC]">{formatZonedTime(trip.departureAt, data.timeZone, data.locale)}</span>
									· {trip.originStation.code} → {trip.destinationStation.code}
								</p>
								<p class="truncate text-[11px] text-slate-600">{trip.vehicle.name}</p>
							</div>
							<a
								href={`/staff/trips/${trip.id}/manifest`}
								class="inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-lg bg-[#EFF6FF] px-2.5 text-xs font-semibold text-[#004C99] no-underline transition-colors hover:bg-[#DBEAFE]"
							>
								<Users class="h-3.5 w-3.5" aria-hidden="true" />
								<span>Manifest</span>
							</a>
						</div>
					{/each}
				</div>
			{/if}
		</aside>
	</div>
</StaffShell>

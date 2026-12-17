<!-- Copyright (C) 2026 Transport Reservation Contributors -->
<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->

<script lang="ts">
	import { enhance } from '$app/forms';
	import { Button } from 'konsta/svelte';
	import { AlertCircle, CreditCard } from '@lucide/svelte';
	import { t } from '#lib/i18n/index.ts';
	import { formatIdr } from '#lib/domain/pricing.ts';
	import { formatZonedDateTime } from '#lib/domain/time.ts';
	import { getAvailableSeatCount } from '#lib/domain/seat-availability.ts';
	import type { CashPaymentEvaluation } from '#lib/domain/cash-register.ts';
	import StaffShell from '#lib/components/staff/StaffShell.svelte';
	import CashPaymentBox from '#lib/components/staff/CashPaymentBox.svelte';
	import PhoneInput from '#lib/components/ui/PhoneInput.svelte';
	import SeatMap from '#lib/components/ui/SeatMap.svelte';
	import TransportModeLabel from '#lib/components/ui/TransportModeLabel.svelte';

	let { data, form } = $props();
	let selectedSeatIds = $state<string[]>([]);
	let passengerNames = $state<Record<string, string>>({});
	let contactName = $state('');
	let contactPhone = $state('');
	let contactEmail = $state('');
	let sameAsContact = $state(false);
	let cashReceived = $state(true);
	let cashTenderedDigits = $state('');
	let cashEvaluation = $state<CashPaymentEvaluation>({ status: 'empty', totalIdr: 0, tenderedIdr: null, changeIdr: 0, shortfallIdr: 0, canSubmit: false });
	let submitting = $state(false);
	let lastTripId = $state('');

	$effect(() => {
		if (data.selectedTripId !== lastTripId) {
			lastTripId = data.selectedTripId;
			selectedSeatIds = [];
			passengerNames = {};
			sameAsContact = false;
			cashTenderedDigits = '';
		}
	});

	const selectedItems = $derived(
		(data.seatMapData?.seats ?? []).filter((s) => selectedSeatIds.includes(s.seat.id))
	);
	const totalIdr = $derived(selectedItems.reduce((sum, s) => sum + s.priceIdr, 0));



	function toggleSeat(seatId: string) {
		if (selectedSeatIds.includes(seatId)) {
			selectedSeatIds = selectedSeatIds.filter((id) => id !== seatId);
		} else if (selectedSeatIds.length < data.maxSeatsPerBooking) {
			selectedSeatIds = [...selectedSeatIds, seatId];
			if (sameAsContact && selectedSeatIds.length === 1 && contactName.trim()) {
				passengerNames[seatId] = contactName.trim();
			}
		}
	}

	function toggleSameAsContact(checked: boolean) {
		sameAsContact = checked;
		const first = selectedItems[0];
		if (checked && first) {
			passengerNames[first.seat.id] = contactName.trim();
		}
	}

	const seatsPayload = $derived(
		JSON.stringify(
			selectedItems.map((item) => ({
				vehicleSeatId: item.seat.id,
				passengerName: (passengerNames[item.seat.id] ?? '').trim()
			}))
		)
	);

	const validationHint = $derived.by(() => {
		const details = form?.details as
			| { issues?: Array<{ path?: (string | number)[]; message?: string }> }
			| null
			| undefined;
		if (!details?.issues || details.issues.length === 0) return null;
		const first = details.issues[0];
		const field = first.path?.join('.') || '';
		if (field === 'contactPhone') {
			return data.locale === 'id'
				? 'No. HP harus berupa 8–15 digit angka yang valid (mis. 081234567890).'
				: 'Phone number must be 8–15 valid digits (e.g. 081234567890).';
		}
		if (field === 'contactName') {
			return data.locale === 'id'
				? 'Nama kontak minimal 2 karakter.'
				: 'Contact name must be at least 2 characters.';
		}
		if (field === 'contactEmail') {
			return data.locale === 'id'
				? 'Format email tidak valid (kosongkan jika tidak ada).'
				: 'Invalid email format (leave empty if none).';
		}
		if (field.startsWith('seats')) {
			return data.locale === 'id'
				? 'Pastikan minimal 1 kursi dipilih dan nama setiap penumpang minimal 2 karakter.'
				: 'Select at least 1 seat and enter at least 2 characters for each passenger name.';
		}
		return null;
	});
</script>

<svelte:head>
	<title>{data.locale === 'id' ? 'Penjualan Loket' : 'Counter Sale'} — {t(data.locale, 'app.name')}</title>
</svelte:head>

<StaffShell
	locale={data.locale}
	activePath="/staff/counter"
	title={data.locale === 'id' ? 'Penjualan Tiket Loket (Tunai)' : 'Walk-in Counter Sale (Cash)'}
	subtitle={data.locale === 'id'
		? 'Pilih jadwal, pilih kursi penumpang, terima tunai, dan terbitkan e-tiket secara instan.'
		: 'Choose a trip, select passenger seats, collect cash, and issue e-tickets instantly.'}
	userRole={data.user?.role}
>
	{#if form?.errorCode}
		<div
			role="alert"
			class="flex items-start gap-2.5 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
		>
			<AlertCircle class="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
			<div class="space-y-0.5">
				<p class="font-medium">{t(data.locale, `error.${form.errorCode}`)}</p>
				{#if validationHint}
					<p class="text-xs text-red-600">{validationHint}</p>
				{/if}
			</div>
		</div>
	{/if}

	<!-- Step 1: Select Trip -->
	<form method="GET" class="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
		<label for="tripId" class="mb-2 block text-xs font-semibold text-slate-700">
			{data.locale === 'id' ? 'Pilih Jadwal Keberangkatan' : 'Select Departure Trip'}
		</label>
		<div class="flex flex-col gap-2.5 sm:flex-row sm:items-center">
			<select
				id="tripId"
				name="tripId"
				value={data.selectedTripId}
				onchange={(e) => e.currentTarget.form?.requestSubmit()}
				class="min-h-[44px] flex-1 rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 focus:border-[#0066CC] focus:outline-none"
			>
				<option value="">
					-- {data.locale === 'id' ? 'Pilih jadwal keberangkatan' : 'Choose departure trip'} --
				</option>
				{#each data.upcomingTrips as trip (trip.id)}
					{@const available = getAvailableSeatCount(trip)}
					<option value={trip.id}>
						[{t(data.locale, `mode.${trip.vehicle.transportMode}`)}] {formatZonedDateTime(trip.departureAt, data.timeZone, data.locale)} · {trip.originStation.code} → {trip.destinationStation.code} ({trip.vehicle.name}) [{available}/{trip.totalActiveSeats} {data.locale === 'id' ? 'sisa kursi' : 'seats left'}]
					</option>
				{/each}
			</select>
			<Button type="submit" class="!h-auto min-h-[44px] shrink-0 px-5 py-2.5 sm:w-auto">
				{data.locale === 'id' ? 'Muat Denah' : 'Load Seats'}
			</Button>
		</div>
	</form>

	{#if data.seatMapData}
		<div class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-4 shadow-xs">
			<div class="space-y-1">
				<TransportModeLabel
					mode={data.seatMapData.trip.vehicle.transportMode}
					locale={data.locale}
					vehicleName={data.seatMapData.trip.vehicle.name}
				/>
				<p class="text-base font-bold text-slate-900">
					{data.seatMapData.trip.originStation.city} ({data.seatMapData.trip.originStation.code}) →
					{data.seatMapData.trip.destinationStation.city} ({data.seatMapData.trip.destinationStation.code})
				</p>
			</div>
			<p class="tabular-nums text-sm font-semibold text-slate-700">
				{formatZonedDateTime(data.seatMapData.trip.departureAt, data.timeZone, data.locale)}
			</p>
		</div>

		<div class="grid gap-5 lg:grid-cols-12">
			<div class="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-7">
				<h2 class="mb-3 text-base font-bold text-slate-900">
					{data.locale === 'id' ? 'Pilih Kursi' : 'Select Seats'}
				</h2>
				<SeatMap
					seats={data.seatMapData.seats.map((s) => ({
						id: s.seat.id,
						seatLabel: s.seat.seatLabel,
						rowNumber: s.seat.rowNumber,
						columnNumber: s.seat.columnNumber,
						seatClass: s.seat.seatClass,
						displayState: s.displayState,
						priceIdr: s.priceIdr
					}))}
					rows={data.seatMapData.trip.vehicle.layoutRows}
					columns={data.seatMapData.trip.vehicle.layoutColumns}
					aisleAfter={data.seatMapData.trip.vehicle.layoutAisleAfter}
					selectedIds={selectedSeatIds}
					maxSelectable={data.maxSeatsPerBooking}
					locale={data.locale}
					onToggle={toggleSeat}
				/>
			</div>

			<div class="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-5">
				<h2 class="mb-4 text-base font-bold text-slate-900">
					{data.locale === 'id' ? 'Data Penumpang & Pembayaran Tunai' : 'Passenger & Cash Payment'}
				</h2>

				<form
					method="POST"
					use:enhance={() => {
						submitting = true;
						return async ({ update }) => {
							submitting = false;
							await update();
						};
					}}
					class="space-y-4"
				>
					<input type="hidden" name="tripId" value={data.seatMapData.trip.id} />
					<input type="hidden" name="seatsJson" value={seatsPayload} />

					<div>
						<label for="contactName" class="mb-1 block text-xs font-semibold text-slate-700">
							{data.locale === 'id' ? 'Nama Kontak' : 'Contact Name'}
						</label>
						<input
							id="contactName"
							name="contactName"
							type="text"
							required
							minlength={2}
							maxlength={100}
							bind:value={contactName}
							oninput={() => {
								const first = selectedItems[0];
								if (sameAsContact && first) passengerNames[first.seat.id] = contactName.trim();
							}}
							placeholder={data.locale === 'id' ? 'Nama pemesan di loket' : 'Walk-in contact name'}
							class="min-h-[44px] w-full rounded-xl border border-slate-300 px-3.5 text-sm text-slate-900 focus:border-[#0066CC] focus:outline-none"
						/>
					</div>

					<div>
						<label for="contactPhone" class="mb-1 block text-xs font-semibold text-slate-700">
							{data.locale === 'id' ? 'No. HP Kontak' : 'Contact Phone'}
						</label>
						<PhoneInput
							id="contactPhone"
							name="contactPhone"
							bind:value={contactPhone}
							locale={data.locale}
							placeholder="081234567890"
						/>
					</div>

					<div>
						<label for="contactEmail" class="mb-1 block text-xs font-semibold text-slate-700">
							{data.locale === 'id' ? 'Email Kontak (Opsional)' : 'Contact Email (Optional)'}
						</label>
						<input
							id="contactEmail"
							name="contactEmail"
							type="email"
							bind:value={contactEmail}
							placeholder="opsional@contoh.id"
							class="min-h-[44px] w-full rounded-xl border border-slate-300 px-3.5 text-sm text-slate-900 focus:border-[#0066CC] focus:outline-none"
						/>
					</div>

					{#if selectedItems.length > 0}
						<div class="space-y-3 border-t border-slate-200 pt-3">
							<label class="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-[#0066CC]">
								<input
									type="checkbox"
									checked={sameAsContact}
									onchange={(e) => toggleSameAsContact(e.currentTarget.checked)}
									class="h-4 w-4 rounded border-slate-300 text-[#0066CC]"
								/>
								<span>{t(data.locale, 'booking.sameAsContact')}</span>
							</label>

							{#each selectedItems as item, idx (item.seat.id)}
								<div>
									<label
										for={`pax-${item.seat.id}`}
										class="mb-1 block text-xs font-semibold text-slate-700"
									>
										{data.locale === 'id' ? 'Penumpang Kursi' : 'Passenger Seat'}
										<span class="font-mono font-bold text-slate-900">{item.seat.seatLabel}</span>
										· {t(data.locale, `seatClass.${item.seat.seatClass}`)} ({formatIdr(item.priceIdr, data.locale)})
									</label>
									<input
										id={`pax-${item.seat.id}`}
										type="text"
										required
										minlength={2}
										maxlength={80}
										bind:value={passengerNames[item.seat.id]}
										oninput={() => {
											if (idx === 0 && sameAsContact && passengerNames[item.seat.id] !== contactName.trim()) {
												sameAsContact = false;
											}
										}}
										placeholder={t(data.locale, 'booking.passengerPlaceholder')}
										class="min-h-[44px] w-full rounded-xl border border-slate-300 px-3.5 text-sm text-slate-900 focus:border-[#0066CC] focus:outline-none"
									/>
								</div>
							{/each}
						</div>
					{:else}
						<p class="rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600">
							{data.locale === 'id'
								? 'Pilih minimal 1 kursi pada denah di sebelah kiri untuk mengisi nama penumpang.'
								: 'Select at least 1 seat on the seat map to enter passenger names.'}
						</p>
					{/if}

					<CashPaymentBox
						{totalIdr}
						locale={data.locale}
						bind:tenderedDigits={cashTenderedDigits}
						onEvaluationChange={(ev) => (cashEvaluation = ev)}
					/>

					<label class="flex cursor-pointer items-center gap-2.5 rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs font-semibold text-slate-900">
						<input
							type="checkbox"
							name="cashReceived"
							bind:checked={cashReceived}
							required
							class="h-4 w-4 rounded border-slate-300 text-[#0066CC]"
						/>
						<span>
							{data.locale === 'id'
								? 'Uang tunai sesuai nominal di atas sudah diterima & kembalian (jika ada) siap diserahkan'
								: 'Cash matching the amount above has been received & change (if any) is ready'}
						</span>
					</label>

					<Button
						type="submit"
						large
						disabled={submitting || selectedItems.length === 0 || !cashReceived || !cashEvaluation.canSubmit}
						class="!h-auto min-h-[46px] w-full gap-2 py-2.5 whitespace-normal"
					>
						<CreditCard class="h-4 w-4 shrink-0" aria-hidden="true" />
						<span>
							{submitting
								? t(data.locale, 'common.loading')
								: t(data.locale, 'counter.submitButton')}
						</span>
					</Button>
				</form>
			</div>
		</div>
	{/if}
</StaffShell>

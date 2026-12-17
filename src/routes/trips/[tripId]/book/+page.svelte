<!-- Copyright (C) 2026 Transport Reservation Contributors -->
<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->

<script lang="ts">
	import { enhance } from '$app/forms';
	import { ArrowLeft, Clock, ShieldCheck } from '@lucide/svelte';
	import type { ActionData, PageData } from './$types';
	import { formatIdr } from '#lib/domain/pricing.ts';
	import { formatDuration, formatZonedDateTime } from '#lib/domain/time.ts';
	import { t } from '#lib/i18n/index.ts';
	import BookingStepper from '#lib/components/booking/BookingStepper.svelte';
	import DataCard from '#lib/components/ui/DataCard.svelte';
	import PhoneInput from '#lib/components/ui/PhoneInput.svelte';
	import TransportModeLabel from '#lib/components/ui/TransportModeLabel.svelte';

	interface Props {
		data: PageData;
		form: ActionData;
	}

	let { data, form }: Props = $props();

	let contactName = $state('');
	let contactPhone = $state('');
	let contactEmail = $state('');
	let firstPassengerName = $state('');
	let sameAsContact = $state(false);
	let submitting = $state(false);

	$effect(() => {
		if (!contactName && data.user?.fullName) contactName = data.user.fullName;
		if (!contactPhone && data.user?.phone) contactPhone = data.user.phone;
		if (!contactEmail && data.user?.email) contactEmail = data.user.email;
	});

	function toggleSameAsContact(checked: boolean) {
		sameAsContact = checked;
		if (checked) {
			firstPassengerName = contactName;
		}
	}
</script>

<svelte:head>
	<title>{t(data.locale, 'booking.title')} — {t(data.locale, 'app.name')}</title>
</svelte:head>

<div class="space-y-5">
	<div>
		<a
			href={`/trips/${data.trip.id}`}
			class="inline-flex min-h-[40px] items-center gap-1.5 text-sm font-medium text-[#0066CC] no-underline hover:underline"
		>
			<ArrowLeft class="h-4 w-4" aria-hidden="true" />
			{t(data.locale, 'booking.changeSeats')}
		</a>
	</div>

	<BookingStepper currentStep={3} locale={data.locale} />

	<DataCard>
		<h1 class="mb-1 text-[1.375rem] font-semibold tracking-tight text-[#111827]">
			{t(data.locale, 'booking.title')}
		</h1>
		<p class="tabular-nums text-[0.9375rem] text-[#4B5563]">
			{data.trip.originStation.name} ({data.trip.originStation.code}) → {data.trip.destinationStation.name} ({data.trip.destinationStation.code})
		</p>
		<p class="mt-1 tabular-nums flex flex-wrap items-center gap-3 text-[0.875rem] text-[#6B7280]">
			<span>{formatZonedDateTime(data.trip.departureAt, data.timeZone, data.locale)}</span>
			<span class="inline-flex items-center gap-1">
				<Clock class="h-3.5 w-3.5" aria-hidden="true" />
				{formatDuration(data.trip.departureAt, data.trip.arrivalAt, data.locale)}
			</span>
			<TransportModeLabel mode={data.trip.vehicle.transportMode} locale={data.locale} vehicleName={data.trip.vehicle.name} />
		</p>
	</DataCard>

	{#if form?.errorCode}
		<div
			role="alert"
			class="rounded-xl border border-rose-200 bg-rose-50 p-4 text-[0.9375rem] text-rose-800"
		>
			{t(data.locale, `error.${form.errorCode}`)}
			{#if form.details && 'seats' in form.details && Array.isArray(form.details.seats)}
				<span class="ml-1 font-semibold">({form.details.seats.join(', ')})</span>
			{/if}
		</div>
	{/if}

	<form
		method="POST"
		use:enhance={() => {
			submitting = true;
			return async ({ update }) => {
				submitting = false;
				await update();
			};
		}}
		class="space-y-5"
	>
		<input type="hidden" name="idempotencyKey" value={data.idempotencyKey} />

		<DataCard title={t(data.locale, 'booking.contactSection')}>
			<div class="grid grid-cols-1 gap-4 md:grid-cols-3">
				<label class="block">
					<span class="mb-1 block text-[0.8125rem] font-medium text-[#374151]">
						{t(data.locale, 'booking.contactName')}
					</span>
					<input
						type="text"
						name="contactName"
						required
						minlength="2"
						maxlength="100"
						bind:value={contactName}
						oninput={() => {
							if (sameAsContact) firstPassengerName = contactName;
						}}
						class="min-h-[44px] w-full rounded-xl border border-black/15 px-3 text-[0.9375rem]"
					/>
				</label>

				<label class="block">
					<span class="mb-1 block text-[0.8125rem] font-medium text-[#374151]">
						{t(data.locale, 'booking.contactPhone')}
					</span>
					<PhoneInput
						name="contactPhone"
						bind:value={contactPhone}
						locale={data.locale}
						class="min-h-[44px] w-full rounded-xl border border-black/15 bg-white px-3 text-[0.9375rem]"
					/>
				</label>

				<label class="block">
					<span class="mb-1 block text-[0.8125rem] font-medium text-[#374151]">
						{t(data.locale, 'booking.contactEmail')}
					</span>
					<input
						type="email"
						name="contactEmail"
						bind:value={contactEmail}
						class="min-h-[44px] w-full rounded-xl border border-black/15 px-3 text-[0.9375rem]"
					/>
				</label>
			</div>
		</DataCard>

		<DataCard title={t(data.locale, 'booking.passengersSection')}>
			<div class="space-y-4">
				{#each data.selectedSeats as seat, idx (seat.id)}
					<input type="hidden" name="seatId" value={seat.id} />
					<div class="space-y-2">
						{#if idx === 0}
							<label class="inline-flex cursor-pointer items-center gap-2 text-[0.8125rem] font-medium text-[#0066CC]">
								<input
									type="checkbox"
									checked={sameAsContact}
									onchange={(e) => toggleSameAsContact(e.currentTarget.checked)}
									class="h-4 w-4 rounded border-slate-300 text-[#0066CC]"
								/>
								<span>{t(data.locale, 'booking.sameAsContact')}</span>
							</label>
						{/if}
						<div class="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
							<label class="flex-1">
								<span class="mb-1 block text-[0.8125rem] font-medium text-[#374151]">
									{t(data.locale, 'booking.passengerName', { seat: seat.seatLabel })}
									({t(data.locale, `seatClass.${seat.seatClass}`)})
								</span>
								{#if idx === 0}
									<input
										type="text"
										name={`passenger_${seat.id}`}
										required
										minlength="2"
										maxlength="80"
										bind:value={firstPassengerName}
										oninput={() => {
											if (sameAsContact && firstPassengerName !== contactName) {
												sameAsContact = false;
											}
										}}
										placeholder={t(data.locale, 'booking.passengerPlaceholder')}
										class="min-h-[44px] w-full rounded-xl border border-black/15 px-3 text-[0.9375rem]"
									/>
								{:else}
									<input
										type="text"
										name={`passenger_${seat.id}`}
										required
										minlength="2"
										maxlength="80"
										placeholder={t(data.locale, 'booking.passengerPlaceholder')}
										class="min-h-[44px] w-full rounded-xl border border-black/15 px-3 text-[0.9375rem]"
									/>
								{/if}
							</label>
							<div class="tabular-nums text-[0.9375rem] font-bold text-[#C2410C] sm:pt-5">
								{formatIdr(seat.priceIdr, data.locale)}
							</div>
						</div>
					</div>
				{/each}
			</div>
		</DataCard>

		<DataCard title={t(data.locale, 'booking.refundPolicyTitle')}>
			<div class="flex items-start gap-3 text-[0.875rem] text-[#374151]">
				<ShieldCheck class="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" aria-hidden="true" />
				<div class="space-y-1">
					<p class="font-semibold text-[#111827]">
						{t(data.locale, 'booking.refundPolicyHeadline', {
							percent: data.refundPercent,
							hours: data.cancelDeadlineHours
						})}
					</p>
					<p class="text-[0.8125rem] text-[#52525B]">
						{t(data.locale, 'booking.refundPolicyDetail')}
					</p>
				</div>
			</div>
		</DataCard>

		<DataCard title={t(data.locale, 'booking.summary')}>
			<div class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
				<div class="space-y-1">
					<div class="text-[0.875rem] text-[#4B5563]">
						{t(data.locale, 'booking.total')} ({data.selectedSeats.length}
						{data.locale === 'id' ? 'kursi' : 'seat(s)'})
					</div>
					<div class="tabular-nums text-[1.25rem] font-bold text-[#C2410C]">
						{formatIdr(data.totalAmountIdr, data.locale)}
					</div>
					<p class="text-[0.8125rem] text-[#6B7280]">
						{t(data.locale, 'booking.holdNotice', { minutes: data.holdMinutes })}
					</p>
				</div>
				<button
					type="submit"
					disabled={submitting}
					class="interactive-transition min-h-[44px] rounded-xl bg-[#0066CC] px-6 text-[0.9375rem] font-semibold text-white hover:opacity-95 disabled:opacity-60"
				>
					{submitting ? t(data.locale, 'common.loading') : t(data.locale, 'booking.submitHold')}
				</button>
			</div>
		</DataCard>
	</form>
</div>

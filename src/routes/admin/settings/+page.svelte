<!-- Copyright (C) 2026 Transport Reservation Contributors -->
<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->

<script lang="ts">
	import { enhance } from '$app/forms';
	import { Button } from 'konsta/svelte';
	import { AlertCircle, Building2, CheckCircle2, Landmark, ShieldCheck } from '@lucide/svelte';
	import { t } from '#lib/i18n/index.ts';
	import AdminShell from '#lib/components/admin/AdminShell.svelte';
	import AdminToast from '#lib/components/admin/AdminToast.svelte';

	let { data, form } = $props();

	let bankName = $state('');
	let bankAccountNumber = $state('');
	let bankAccountHolder = $state('');
	let hydrated = $state(false);
	let saving = $state(false);

	let toastMsg = $state<string | null>(null);
	let toastTone = $state<'success' | 'error'>('success');

	function showToast(msg: string, tone: 'success' | 'error' = 'success') {
		toastTone = tone;
		toastMsg = msg;
	}

	$effect(() => {
		if (!hydrated) {
			bankName = data.settings.bank_name ?? '';
			bankAccountNumber = data.settings.bank_account_number ?? '';
			bankAccountHolder = data.settings.bank_account_holder ?? '';
			hydrated = true;
		}
	});
</script>

<svelte:head>
	<title>{data.locale === 'id' ? 'Pengaturan Bisnis' : 'Business Settings'} — {t(data.locale, 'app.name')}</title>
</svelte:head>

<AdminToast message={toastMsg} tone={toastTone} onDismiss={() => (toastMsg = null)} />

<AdminShell
	locale={data.locale}
	activePath="/admin/settings"
	title={data.locale === 'id' ? 'Pengaturan Bisnis & Rekening Transfer' : 'Business & Bank Transfer Settings'}
	subtitle={data.locale === 'id'
		? 'Perubahan pada halaman ini langsung berlaku pada halaman pencarian, checkout, panduan, dan validasi pemesanan.'
		: 'Changes here apply immediately to search, checkout, guide rules, and booking validation.'}
>
	{#if form?.saved}
		<div class="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
			<CheckCircle2 class="h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
			<span>{data.locale === 'id' ? 'Pengaturan bisnis berhasil disimpan.' : 'Business settings saved successfully.'}</span>
		</div>
	{/if}

	{#if form?.errorCode}
		<div role="alert" class="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
			<AlertCircle class="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
			<span>{t(data.locale, `error.${form.errorCode}`)}</span>
		</div>
	{/if}

	<form
		method="POST"
		use:enhance={() => {
			saving = true;
			return async ({ result, update }) => {
				await update({ reset: false });
				saving = false;
				if (result.type === 'success') {
					showToast(
						data.locale === 'id' ? 'Pengaturan bisnis berhasil disimpan.' : 'Business settings saved successfully.',
						'success'
					);
				} else if (result.type === 'failure') {
					showToast(
						data.locale === 'id' ? 'Gagal menyimpan pengaturan. Periksa kembali isian.' : 'Failed to save settings. Check inputs.',
						'error'
					);
				}
			};
		}}
		class="space-y-5"
	>
		<!-- Seksi 1: Identitas Operator -->
		<section class="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
			<div class="flex items-center gap-2 border-b border-slate-100 pb-3">
				<Building2 class="h-4 w-4 text-[#0066CC]" aria-hidden="true" />
				<h2 class="text-base font-bold text-slate-900">
					{data.locale === 'id' ? 'Identitas Operator & Bantuan' : 'Operator Identity & Support'}
				</h2>
			</div>
			<div class="grid gap-4 sm:grid-cols-2">
				<div>
					<label for="operator_name" class="mb-1 block text-xs font-semibold text-slate-700">
						{data.locale === 'id' ? 'Nama Operator' : 'Operator Name'}
					</label>
					<input id="operator_name" name="operator_name" type="text" required value={data.settings.operator_name} class="min-h-[44px] w-full rounded-xl border border-slate-300 px-3 text-sm" />
				</div>
				<div>
					<label for="support_contact" class="mb-1 block text-xs font-semibold text-slate-700">
						{data.locale === 'id' ? 'Kontak Bantuan (WhatsApp / Telepon / Email)' : 'Support Contact'}
					</label>
					<input id="support_contact" name="support_contact" type="text" value={data.settings.support_contact} class="min-h-[44px] w-full rounded-xl border border-slate-300 px-3 text-sm" />
				</div>
			</div>
		</section>

		<!-- Seksi 2: Rekening Transfer + Pratinjau Pelanggan -->
		<section class="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
			<div class="flex items-center gap-2 border-b border-slate-100 pb-3">
				<Landmark class="h-4 w-4 text-[#0066CC]" aria-hidden="true" />
				<h2 class="text-base font-bold text-slate-900">
					{data.locale === 'id' ? 'Rekening Transfer Bank Manual' : 'Manual Bank Transfer Account'}
				</h2>
			</div>
			<div class="grid gap-4 lg:grid-cols-12">
				<div class="grid gap-4 sm:grid-cols-2 lg:col-span-7">
					<div>
						<label for="bank_name" class="mb-1 block text-xs font-semibold text-slate-700">
							{data.locale === 'id' ? 'Nama Bank' : 'Bank Name'}
						</label>
						<input id="bank_name" name="bank_name" type="text" bind:value={bankName} placeholder="BCA / BRI / Mandiri" class="min-h-[44px] w-full rounded-xl border border-slate-300 px-3 text-sm" />
					</div>
					<div>
						<label for="bank_account_number" class="mb-1 block text-xs font-semibold text-slate-700">
							{data.locale === 'id' ? 'Nomor Rekening' : 'Account Number'}
						</label>
						<input id="bank_account_number" name="bank_account_number" type="text" bind:value={bankAccountNumber} class="min-h-[44px] w-full rounded-xl border border-slate-300 px-3 font-mono text-sm" />
					</div>
					<div class="sm:col-span-2">
						<label for="bank_account_holder" class="mb-1 block text-xs font-semibold text-slate-700">
							{data.locale === 'id' ? 'Atas Nama Rekening' : 'Account Holder Name'}
						</label>
						<input id="bank_account_holder" name="bank_account_holder" type="text" bind:value={bankAccountHolder} class="min-h-[44px] w-full rounded-xl border border-slate-300 px-3 text-sm" />
					</div>
				</div>

				<div class="rounded-xl border border-[#0066CC]/20 bg-[#0066CC]/5 p-4 lg:col-span-5 space-y-1.5">
					<p class="text-[11px] font-bold text-[#0066CC]">
						{data.locale === 'id' ? 'Pratinjau di Halaman Pembayaran Pelanggan' : 'Customer Payment Page Preview'}
					</p>
					<p class="text-sm font-bold text-slate-900">{bankName || '—'}</p>
					<p class="font-mono text-base font-bold text-[#0066CC]">{bankAccountNumber || '—'}</p>
					<p class="text-xs text-slate-700">
						{data.locale === 'id' ? 'a.n.' : 'Holder:'} <strong>{bankAccountHolder || '—'}</strong>
					</p>
				</div>
			</div>
		</section>

		<!-- Seksi 3: Kebijakan Pemesanan & Refund -->
		<section class="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
			<div class="flex items-center gap-2 border-b border-slate-100 pb-3">
				<ShieldCheck class="h-4 w-4 text-[#0066CC]" aria-hidden="true" />
				<h2 class="text-base font-bold text-slate-900">
					{data.locale === 'id' ? 'Aturan Pemesanan, Batas Kursi & Refund' : 'Booking, Seat Limit & Refund Rules'}
				</h2>
			</div>
			<div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
				<div>
					<label for="hold_minutes_bank_transfer" class="mb-1 block text-xs font-semibold text-slate-700">
						{data.locale === 'id' ? 'Batas Waktu Bayar Transfer (menit)' : 'Bank Transfer Hold Limit (minutes)'}
					</label>
					<input id="hold_minutes_bank_transfer" name="hold_minutes_bank_transfer" type="number" min={5} max={1440} required value={data.settings.hold_minutes_bank_transfer} class="min-h-[44px] w-full rounded-xl border border-slate-300 px-3 text-sm tabular-nums" />
				</div>
				<div>
					<label for="online_sales_close_minutes" class="mb-1 block text-xs font-semibold text-slate-700">
						{data.locale === 'id' ? 'Tutup Jual Online Sebelum Berangkat (menit)' : 'Close Online Sales Before Departure (min)'}
					</label>
					<input id="online_sales_close_minutes" name="online_sales_close_minutes" type="number" min={0} max={1440} required value={data.settings.online_sales_close_minutes} class="min-h-[44px] w-full rounded-xl border border-slate-300 px-3 text-sm tabular-nums" />
				</div>
				<div>
					<label for="max_seats_per_booking" class="mb-1 block text-xs font-semibold text-slate-700">
						{data.locale === 'id' ? 'Maks. Kursi per Transaksi (1–20)' : 'Max Seats per Booking (1–20)'}
					</label>
					<input id="max_seats_per_booking" name="max_seats_per_booking" type="number" min={1} max={20} required value={data.settings.max_seats_per_booking} class="min-h-[44px] w-full rounded-xl border border-slate-300 px-3 text-sm tabular-nums" />
				</div>
				<div>
					<label for="cancellation_cutoff_hours" class="mb-1 block text-xs font-semibold text-slate-700">
						{data.locale === 'id' ? 'Batas Batal Mandiri Pelanggan (jam)' : 'Customer Cancellation Cutoff (hours)'}
					</label>
					<input id="cancellation_cutoff_hours" name="cancellation_cutoff_hours" type="number" min={0} max={168} required value={data.settings.cancellation_cutoff_hours} class="min-h-[44px] w-full rounded-xl border border-slate-300 px-3 text-sm tabular-nums" />
				</div>
				<div>
					<label for="refund_percent" class="mb-1 block text-xs font-semibold text-slate-700">
						{data.locale === 'id' ? 'Persentase Refund Pembatalan (%)' : 'Cancellation Refund Percentage (%)'}
					</label>
					<input id="refund_percent" name="refund_percent" type="number" min={0} max={100} required value={data.settings.refund_percent} class="min-h-[44px] w-full rounded-xl border border-slate-300 px-3 text-sm tabular-nums" />
				</div>
			</div>
		</section>

		<Button type="submit" large disabled={saving} class="!h-auto min-h-[44px] w-full py-2.5 sm:w-auto">
			{saving ? (data.locale === 'id' ? 'Menyimpan...' : 'Saving...') : t(data.locale, 'common.save')}
		</Button>
	</form>
</AdminShell>

<!-- Copyright (C) 2026 Transport Reservation Contributors -->
<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->

<script lang="ts">
	import { enhance } from '$app/forms';
	import { Button } from 'konsta/svelte';
	import {
		AlertCircle,
		CheckCircle2,
		CheckSquare,
		MousePointerClick,
		Plus,
		Search,
		Sparkles,
		X
	} from '@lucide/svelte';
	import { t } from '#lib/i18n/index.ts';
	import { generateSeatLayout, type SeatClassRange } from '#lib/domain/layout.ts';
	import type { SeatClass, TransportMode } from '#lib/domain/types.ts';
	import AdminShell from '#lib/components/admin/AdminShell.svelte';
	import AdminToast from '#lib/components/admin/AdminToast.svelte';
	import TransportModeLabel from '#lib/components/ui/TransportModeLabel.svelte';

	let { data, form } = $props();

	let showCreateForm = $state(false);
	let code = $state('');
	let name = $state('');
	let transportMode = $state<TransportMode>('bus');
	let layoutRows = $state(8);
	let layoutColumns = $state(4);
	let layoutAisleAfter = $state<number>(2);
	let multiClass = $state(true);
	let primaryClass = $state<SeatClass>('economy');
	let frontClass = $state<SeatClass>('executive');
	let frontRows = $state(2);
	let searchQuery = $state('');
	let submittingCreate = $state(false);

	// Seat map inspector interactive states
	let editMode = $state<'instant' | 'batch'>('instant');
	let selectedSeatIds = $state<string[]>([]);
	let lastSelectedSeatIndex = $state<number | null>(null);
	let pendingSeatId = $state<string | null>(null);
	let pendingBulk = $state(false);
	let toastState = $state<{ message: string; tone: 'success' | 'error' } | null>(null);

	// Reset batch selection whenever inspected vehicle switches
	const inspectedVehicleId = $derived(data.inspected?.vehicle.id ?? null);
	$effect(() => {
		inspectedVehicleId;
		selectedSeatIds = [];
		lastSelectedSeatIndex = null;
	});

	interface Preset {
		id: string;
		labelId: string;
		labelEn: string;
		mode: TransportMode;
		rows: number;
		cols: number;
		aisle: number;
		multi: boolean;
		frontClass: SeatClass;
		frontRows: number;
		primaryClass: SeatClass;
	}

	const presets: Preset[] = [
		{
			id: 'bus-mix',
			labelId: 'Bus 2-2 Campuran (32 kursi: 2 brs Eks + 6 brs Eko)',
			labelEn: 'Bus 2-2 Mixed (32 seats: 2 Exec + 6 Eco)',
			mode: 'bus',
			rows: 8,
			cols: 4,
			aisle: 2,
			multi: true,
			frontClass: 'executive',
			frontRows: 2,
			primaryClass: 'economy'
		},
		{
			id: 'bus-eco',
			labelId: 'Bus Ekonomi 2-2 (40 kursi)',
			labelEn: 'Economy Bus 2-2 (40 seats)',
			mode: 'bus',
			rows: 10,
			cols: 4,
			aisle: 2,
			multi: false,
			frontClass: 'executive',
			frontRows: 0,
			primaryClass: 'economy'
		},
		{
			id: 'shuttle',
			labelId: 'Shuttle HiAce 2-1 (12 kursi)',
			labelEn: 'Shuttle HiAce 2-1 (12 seats)',
			mode: 'shuttle',
			rows: 4,
			cols: 3,
			aisle: 2,
			multi: false,
			frontClass: 'executive',
			frontRows: 0,
			primaryClass: 'executive'
		},
		{
			id: 'train',
			labelId: 'Kereta Api 2-2 (48 kursi)',
			labelEn: 'Train Coach 2-2 (48 seats)',
			mode: 'train',
			rows: 12,
			cols: 4,
			aisle: 2,
			multi: true,
			frontClass: 'business',
			frontRows: 4,
			primaryClass: 'economy'
		},
		{
			id: 'ferry',
			labelId: 'Kapal Feri 3-3 (36 kursi)',
			labelEn: 'Ferry Cabin 3-3 (36 seats)',
			mode: 'ferry',
			rows: 6,
			cols: 6,
			aisle: 3,
			multi: true,
			frontClass: 'executive',
			frontRows: 2,
			primaryClass: 'economy'
		}
	];

	function applyPreset(p: Preset) {
		transportMode = p.mode;
		layoutRows = p.rows;
		layoutColumns = p.cols;
		layoutAisleAfter = p.aisle;
		multiClass = p.multi;
		frontClass = p.frontClass;
		frontRows = p.frontRows;
		primaryClass = p.primaryClass;
	}

	const safeAisle = $derived.by(() => {
		if (!layoutAisleAfter || layoutAisleAfter <= 0 || layoutAisleAfter >= layoutColumns) {
			return null;
		}
		return layoutAisleAfter;
	});

	const computedClassRanges = $derived.by<SeatClassRange[]>(() => {
		const rows = Math.max(1, Math.min(60, Math.floor(layoutRows || 1)));
		if (multiClass && rows > 1 && frontRows >= 1 && frontRows < rows && frontClass !== primaryClass) {
			return [
				{ fromRow: 1, toRow: frontRows, seatClass: frontClass },
				{ fromRow: frontRows + 1, toRow: rows, seatClass: primaryClass }
			];
		}
		return [{ fromRow: 1, toRow: rows, seatClass: primaryClass }];
	});

	const previewResult = $derived.by(() => {
		const rows = Math.floor(layoutRows || 0);
		const cols = Math.floor(layoutColumns || 0);
		if (rows < 1 || rows > 60 || cols < 1 || cols > 8) {
			return {
				seats: [],
				error:
					data.locale === 'id'
						? 'Baris harus 1–60 dan kolom harus 1–8.'
						: 'Rows must be 1–60 and columns must be 1–8.'
			};
		}
		if (layoutAisleAfter > 0 && layoutAisleAfter >= cols) {
			return {
				seats: [],
				error:
					data.locale === 'id'
						? `Lorong harus lebih kecil dari jumlah kolom (maks. ${cols - 1} atau 0 untuk tanpa lorong).`
						: `Aisle must be less than columns (max ${cols - 1} or 0 for no aisle).`
			};
		}
		try {
			const seats = generateSeatLayout(rows, cols, safeAisle, computedClassRanges);
			return { seats, error: null };
		} catch (e) {
			return { seats: [], error: e instanceof Error ? e.message : 'Invalid layout' };
		}
	});

	const previewGridRows = $derived.by(() => {
		const map = new Map<number, typeof previewResult.seats>();
		for (const s of previewResult.seats) {
			const arr = map.get(s.rowNumber) ?? [];
			arr.push(s);
			map.set(s.rowNumber, arr);
		}
		return Array.from(map.entries()).sort((a, b) => a[0] - b[0]);
	});

	const inspectedOrderedSeats = $derived.by(() => {
		if (!data.inspected) return [];
		return [...data.inspected.seats].sort((a, b) =>
			a.rowNumber !== b.rowNumber ? a.rowNumber - b.rowNumber : a.columnNumber - b.columnNumber
		);
	});

	const inspectedGridRows = $derived.by(() => {
		if (!data.inspected) return [];
		const map = new Map<number, typeof data.inspected.seats>();
		for (const s of inspectedOrderedSeats) {
			const arr = map.get(s.rowNumber) ?? [];
			arr.push(s);
			map.set(s.rowNumber, arr);
		}
		return Array.from(map.entries()).sort((a, b) => a[0] - b[0]);
	});

	const inspectedStats = $derived.by(() => {
		if (!data.inspected) return { active: 0, inactive: 0, total: 0 };
		const active = data.inspected.seats.filter((s) => s.isActive).length;
		const total = data.inspected.seats.length;
		return { active, inactive: total - active, total };
	});

	const inactiveSeatIds = $derived.by(() =>
		data.inspected ? data.inspected.seats.filter((s) => !s.isActive).map((s) => s.id) : []
	);

	const selectedSet = $derived(new Set(selectedSeatIds));

	const filteredVehicles = $derived.by(() => {
		const q = searchQuery.trim().toLowerCase();
		if (!q) return data.vehicles;
		return data.vehicles.filter(
			(v) =>
				v.code.toLowerCase().includes(q) ||
				v.name.toLowerCase().includes(q) ||
				v.transportMode.toLowerCase().includes(q)
		);
	});

	function seatClassTone(sc: SeatClass, active = true, selected = false): string {
		if (selected) {
			return 'border-[#0066CC] bg-[#0066CC] text-white ring-2 ring-[#0066CC]/30';
		}
		if (!active) {
			return 'border-dashed border-slate-400 bg-slate-100/80 text-slate-600';
		}
		if (sc === 'executive') return 'border-indigo-300 bg-indigo-50 text-indigo-800';
		if (sc === 'business') return 'border-amber-300 bg-amber-50 text-amber-900';
		return 'border-[#0066CC]/35 bg-[#0066CC]/5 text-[#0066CC]';
	}

	function toggleBatchSeat(seatId: string, shiftKey: boolean) {
		const idx = inspectedOrderedSeats.findIndex((s) => s.id === seatId);
		if (shiftKey && lastSelectedSeatIndex !== null && idx !== -1) {
			const start = Math.min(lastSelectedSeatIndex, idx);
			const end = Math.max(lastSelectedSeatIndex, idx);
			const next = new Set(selectedSeatIds);
			for (let i = start; i <= end; i++) {
				next.add(inspectedOrderedSeats[i].id);
			}
			selectedSeatIds = Array.from(next);
			lastSelectedSeatIndex = idx;
			return;
		}
		if (selectedSet.has(seatId)) {
			selectedSeatIds = selectedSeatIds.filter((id) => id !== seatId);
		} else {
			selectedSeatIds = [...selectedSeatIds, seatId];
		}
		lastSelectedSeatIndex = idx === -1 ? null : idx;
	}

	function handleWindowKeydown(e: KeyboardEvent) {
		if (e.key === 'Escape' && selectedSeatIds.length > 0) {
			selectedSeatIds = [];
			lastSelectedSeatIndex = null;
		}
	}

	function showToast(message: string, tone: 'success' | 'error' = 'success') {
		toastState = { message, tone };
	}
</script>

<svelte:window onkeydown={handleWindowKeydown} />

<svelte:head>
	<title>{data.locale === 'id' ? 'Armada & Denah Kursi' : 'Fleet & Seat Layouts'} — {t(data.locale, 'app.name')}</title>
</svelte:head>

<AdminShell
	locale={data.locale}
	activePath="/admin/vehicles"
	title={data.locale === 'id' ? 'Master Armada & Denah Kursi' : 'Fleet & Seat Layout Designer'}
	subtitle={data.locale === 'id'
		? 'Kelola denah kursi secara langsung tanpa menutup panel, mendukung klik cepat, toggle per baris, dan ubah massal.'
		: 'Manage cabin seat maps in-place without closing the panel, supporting instant click, row toggle, and batch updates.'}
>
	{#snippet headerAction()}
		<button
			type="button"
			onclick={() => (showCreateForm = !showCreateForm)}
			class="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold transition-colors {showCreateForm
				? 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
				: 'bg-[#0066CC] text-white hover:bg-[#0052A3]'}"
		>
			{#if showCreateForm}
				<X class="h-4 w-4" aria-hidden="true" />
				<span>{data.locale === 'id' ? 'Tutup Form Armada' : 'Close Form'}</span>
			{:else}
				<Plus class="h-4 w-4" aria-hidden="true" />
				<span>{data.locale === 'id' ? 'Tambah Armada Baru' : 'Add New Vehicle'}</span>
			{/if}
		</button>
	{/snippet}

	{#if form?.errorCode}
		<div role="alert" class="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
			<AlertCircle class="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
			<span>{t(data.locale, `error.${form.errorCode}`)}</span>
		</div>
	{/if}

	{#if form?.created}
		<div class="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
			<div class="flex items-center gap-2">
				<CheckCircle2 class="h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
				<span>
					{data.locale === 'id'
						? `Armada ${form.createdVehicleCode} berhasil dibuat (${form.createdSeatCount} kursi).`
						: `Vehicle ${form.createdVehicleCode} created (${form.createdSeatCount} seats).`}
				</span>
			</div>
			{#if form.createdVehicleId}
				<a
					href={`/admin/vehicles?inspect=${form.createdVehicleId}`}
					data-sveltekit-noscroll
					class="text-xs font-bold text-emerald-800 underline"
				>
					{data.locale === 'id' ? 'Buka Denah Kursi' : 'Inspect Seat Map'}
				</a>
			{/if}
		</div>
	{/if}

	<!-- Form Tambah Armada (Collapsible — tidak menghalangi ruang kerja utama) -->
	{#if showCreateForm}
		<section class="rounded-2xl border border-[#0066CC]/25 bg-white p-5 shadow-xs space-y-5">
			<div class="flex flex-wrap items-center justify-between gap-2">
				<h2 class="text-base font-bold text-slate-900">
					{data.locale === 'id' ? 'Tambah Armada Baru' : 'Add New Vehicle'}
				</h2>
				<span class="tabular-nums text-xs font-semibold text-slate-600">
					{data.locale === 'id' ? 'Kapasitas Pratinjau:' : 'Preview Capacity:'}
					<strong class="text-[#0066CC]">{previewResult.seats.length} {data.locale === 'id' ? 'kursi' : 'seats'}</strong>
				</span>
			</div>

			<!-- Preset Template 1-Klik -->
			<div class="space-y-1.5">
				<p class="flex items-center gap-1.5 text-xs font-semibold text-slate-600">
					<Sparkles class="h-3.5 w-3.5 text-[#0066CC]" aria-hidden="true" />
					{data.locale === 'id' ? 'Template Denah Cepat (1-Klik):' : 'Quick Layout Presets (1-Click):'}
				</p>
				<div class="flex flex-wrap gap-2">
					{#each presets as p (p.id)}
						<button
							type="button"
							onclick={() => applyPreset(p)}
							class="min-h-[36px] rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-700 transition-colors hover:border-[#0066CC]/40 hover:bg-[#EFF6FF] hover:text-[#0066CC]"
						>
							{data.locale === 'id' ? p.labelId : p.labelEn}
						</button>
					{/each}
				</div>
			</div>

			<div class="grid gap-6 lg:grid-cols-12">
				<form
					method="POST"
					action={inspectedVehicleId ? `?/create&inspect=${inspectedVehicleId}` : '?/create'}
					use:enhance={() => {
						submittingCreate = true;
						return async ({ result, update }) => {
							submittingCreate = false;
							if (result.type === 'success') {
								code = '';
								name = '';
								showCreateForm = false;
								showToast(
									data.locale === 'id' ? 'Armada baru berhasil ditambahkan.' : 'New vehicle created.'
								);
							} else {
								showCreateForm = true;
							}
							await update({ reset: false });
						};
					}}
					class="space-y-4 lg:col-span-7"
				>
					<input type="hidden" name="classRangesJson" value={JSON.stringify(computedClassRanges)} />

					<div class="grid gap-3 sm:grid-cols-2">
						<div>
							<label for="v-code" class="mb-1 block text-xs font-semibold text-slate-700">
								{data.locale === 'id' ? 'Kode Armada' : 'Vehicle Code'}
							</label>
							<input
								id="v-code"
								name="code"
								type="text"
								required
								minlength={2}
								maxlength={30}
								bind:value={code}
								placeholder="BUS-03 / KA-02"
								class="min-h-[44px] w-full rounded-xl border border-slate-300 px-3 font-mono text-sm uppercase focus:border-[#0066CC] focus:outline-none"
							/>
						</div>

						<div>
							<label for="v-name" class="mb-1 block text-xs font-semibold text-slate-700">
								{data.locale === 'id' ? 'Nama Armada' : 'Vehicle Name'}
							</label>
							<input
								id="v-name"
								name="name"
								type="text"
								required
								minlength={2}
								maxlength={120}
								bind:value={name}
								placeholder="Nusantara Express 03"
								class="min-h-[44px] w-full rounded-xl border border-slate-300 px-3 text-sm focus:border-[#0066CC] focus:outline-none"
							/>
						</div>
					</div>

					<div class="grid gap-3 sm:grid-cols-3">
						<div>
							<label for="v-mode" class="mb-1 block text-xs font-semibold text-slate-700">
								{data.locale === 'id' ? 'Moda Transportasi' : 'Transport Mode'}
							</label>
							<select
								id="v-mode"
								name="transportMode"
								bind:value={transportMode}
								class="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm focus:border-[#0066CC] focus:outline-none"
							>
								<option value="bus">{t(data.locale, 'mode.bus')}</option>
								<option value="shuttle">{t(data.locale, 'mode.shuttle')}</option>
								<option value="train">{t(data.locale, 'mode.train')}</option>
								<option value="ferry">{t(data.locale, 'mode.ferry')}</option>
							</select>
						</div>

						<div>
							<label for="v-rows" class="mb-1 block text-xs font-semibold text-slate-700">
								{data.locale === 'id' ? 'Jumlah Baris (1–60)' : 'Rows (1–60)'}
							</label>
							<input
								id="v-rows"
								name="layoutRows"
								type="number"
								min={1}
								max={60}
								required
								bind:value={layoutRows}
								class="min-h-[44px] w-full rounded-xl border border-slate-300 px-3 text-sm tabular-nums focus:border-[#0066CC] focus:outline-none"
							/>
						</div>

						<div>
							<label for="v-cols" class="mb-1 block text-xs font-semibold text-slate-700">
								{data.locale === 'id' ? 'Kursi / Baris (1–8)' : 'Columns (1–8)'}
							</label>
							<input
								id="v-cols"
								name="layoutColumns"
								type="number"
								min={1}
								max={8}
								required
								bind:value={layoutColumns}
								class="min-h-[44px] w-full rounded-xl border border-slate-300 px-3 text-sm tabular-nums focus:border-[#0066CC] focus:outline-none"
							/>
						</div>
					</div>

					<div class="grid gap-3 sm:grid-cols-2">
						<div>
							<label for="v-aisle" class="mb-1 block text-xs font-semibold text-slate-700">
								{data.locale === 'id' ? 'Lorong Setelah Kolom (0 = tanpa)' : 'Aisle After Column (0 = none)'}
							</label>
							<input
								id="v-aisle"
								name="layoutAisleAfter"
								type="number"
								min={0}
								max={Math.max(0, layoutColumns - 1)}
								bind:value={layoutAisleAfter}
								class="min-h-[44px] w-full rounded-xl border border-slate-300 px-3 text-sm tabular-nums focus:border-[#0066CC] focus:outline-none"
							/>
						</div>

						<div>
							<label for="v-default-class" class="mb-1 block text-xs font-semibold text-slate-700">
								{multiClass
									? data.locale === 'id'
										? 'Kelas Baris Belakang (Utama)'
										: 'Rear Rows Class (Default)'
									: data.locale === 'id'
										? 'Kelas Kursi Seluruh Kabin'
										: 'Cabin Seat Class'}
							</label>
							<select
								id="v-default-class"
								name="defaultSeatClass"
								bind:value={primaryClass}
								class="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm focus:border-[#0066CC] focus:outline-none"
							>
								<option value="economy">{t(data.locale, 'seatClass.economy')}</option>
								<option value="business">{t(data.locale, 'seatClass.business')}</option>
								<option value="executive">{t(data.locale, 'seatClass.executive')}</option>
							</select>
						</div>
					</div>

					<!-- Konfigurasi Multi-Kelas -->
					<div class="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-3">
						<label class="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-800">
							<input
								type="checkbox"
								bind:checked={multiClass}
								class="h-4 w-4 rounded border-slate-300 text-[#0066CC]"
							/>
							<span>
								{data.locale === 'id'
									? 'Aktifkan Pembagian Multi-Kelas (baris depan kelas berbeda)'
									: 'Enable Multi-Class Cabin (different class for front rows)'}
							</span>
						</label>

						{#if multiClass && layoutRows > 1}
							<div class="grid gap-3 sm:grid-cols-2">
								<div>
									<label for="v-front-rows" class="mb-1 block text-xs font-semibold text-slate-700">
										{data.locale === 'id'
											? `Baris Depan (1 s.d. maks ${layoutRows - 1})`
											: `Front Rows (1 to max ${layoutRows - 1})`}
									</label>
									<input
										id="v-front-rows"
										type="number"
										min={1}
										max={Math.max(1, layoutRows - 1)}
										bind:value={frontRows}
										class="min-h-[40px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm tabular-nums"
									/>
								</div>
								<div>
									<label for="v-front-class" class="mb-1 block text-xs font-semibold text-slate-700">
										{data.locale === 'id' ? 'Kelas Baris Depan' : 'Front Rows Class'}
									</label>
									<select
										id="v-front-class"
										bind:value={frontClass}
										class="min-h-[40px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm"
									>
										<option value="executive">{t(data.locale, 'seatClass.executive')}</option>
										<option value="business">{t(data.locale, 'seatClass.business')}</option>
										<option value="economy">{t(data.locale, 'seatClass.economy')}</option>
									</select>
								</div>
							</div>
						{/if}
					</div>

					{#if previewResult.error}
						<p role="alert" class="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
							{previewResult.error}
						</p>
					{/if}

					<Button
						type="submit"
						disabled={submittingCreate || Boolean(previewResult.error)}
						class="!h-auto min-h-[44px] w-full gap-2 py-2.5 sm:w-auto"
					>
						<Plus class="h-4 w-4 shrink-0" aria-hidden="true" />
						<span>
							{submittingCreate
								? t(data.locale, 'common.loading')
								: data.locale === 'id'
									? 'Simpan Armada & Buat Denah'
									: 'Create Vehicle & Seat Map'}
						</span>
					</Button>
				</form>

				<!-- Live Visual Cabin Preview -->
				<div class="rounded-2xl border border-slate-200 bg-slate-50 p-4 lg:col-span-5">
					<div class="mb-3 flex flex-wrap items-center justify-between gap-2">
						<p class="text-xs font-bold text-slate-800">
							{data.locale === 'id' ? 'Pratinjau Denah Kabin' : 'Live Cabin Preview'}
						</p>
						<div class="flex flex-wrap gap-1.5 text-[11px] font-semibold">
							<span class="rounded-md border border-indigo-300 bg-indigo-50 px-1.5 py-0.5 text-indigo-800">
								{t(data.locale, 'seatClass.executive')}
							</span>
							<span class="rounded-md border border-amber-300 bg-amber-50 px-1.5 py-0.5 text-amber-900">
								{t(data.locale, 'seatClass.business')}
							</span>
							<span class="rounded-md border border-[#0066CC]/35 bg-[#0066CC]/5 px-1.5 py-0.5 text-[#0066CC]">
								{t(data.locale, 'seatClass.economy')}
							</span>
						</div>
					</div>

					<div class="mb-2.5 rounded-xl bg-slate-200/80 py-1.5 text-center text-[11px] font-semibold text-slate-700">
						{data.locale === 'id' ? 'Depan / Pengemudi' : 'Front / Driver'}
					</div>

					<div class="max-h-[320px] space-y-1.5 overflow-y-auto pr-1">
						{#each previewGridRows as [rowNum, rowSeats] (rowNum)}
							<div class="flex items-center justify-center gap-1.5">
								{#each rowSeats as s (s.seatLabel)}
									<span
										class="inline-flex h-8 min-w-[38px] items-center justify-center rounded-lg border px-1.5 font-mono text-[11px] font-bold {seatClassTone(s.seatClass)}"
									>
										{s.seatLabel}
									</span>
									{#if safeAisle && s.columnNumber === safeAisle}
										<span class="w-4 text-center text-[10px] text-slate-500" aria-hidden="true">·</span>
									{/if}
								{/each}
							</div>
						{/each}
					</div>
				</div>
			</div>
		</section>
	{/if}

	<!-- Ruang Kerja Master–Detail 2 Kolom (Daftar Armada + Inspektor Denah Kursi Langsung) -->
	<div class="grid items-start gap-5 lg:grid-cols-12">
		<!-- Kolom Kiri: Daftar Armada -->
		<section class="rounded-2xl border border-slate-200 bg-white shadow-xs lg:col-span-5">
			<div class="space-y-3 border-b border-slate-100 p-4">
				<div class="flex items-center justify-between gap-2">
					<h2 class="text-base font-bold text-slate-900">
						{data.locale === 'id' ? `Daftar Armada (${filteredVehicles.length})` : `Fleet List (${filteredVehicles.length})`}
					</h2>
				</div>
				<div class="relative">
					<Search class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" aria-hidden="true" />
					<input
						type="search"
						bind:value={searchQuery}
						placeholder={data.locale === 'id' ? 'Cari kode atau nama armada...' : 'Search code or vehicle name...'}
						class="min-h-[40px] w-full rounded-xl border border-slate-300 pl-9 pr-3 text-xs focus:border-[#0066CC] focus:outline-none"
					/>
				</div>
			</div>

			<div class="divide-y divide-slate-100">
				{#each filteredVehicles as v (v.id)}
					{@const isSelected = inspectedVehicleId === v.id}
					<div class="flex flex-wrap items-center justify-between gap-3 p-4 transition-colors {isSelected ? 'bg-[#0066CC]/5' : ''}">
						<div class="min-w-0 space-y-1">
							<div class="flex flex-wrap items-center gap-2">
								<span class="font-mono text-sm font-bold text-[#0066CC]">{v.code}</span>
								<span class="truncate text-sm font-bold text-slate-900">{v.name}</span>
							</div>
							<div class="flex flex-wrap items-center gap-1.5 text-xs text-slate-600">
								<TransportModeLabel mode={v.transportMode} locale={data.locale} />
								<span class="tabular-nums">
									· {v.layoutRows}×{v.layoutColumns} ({v.layoutRows * v.layoutColumns} {data.locale === 'id' ? 'kursi' : 'seats'})
								</span>
							</div>
						</div>
						<a
							href={`/admin/vehicles?inspect=${v.id}`}
							data-sveltekit-noscroll
							class="inline-flex min-h-[38px] shrink-0 items-center rounded-xl border px-3 text-xs font-semibold no-underline transition-colors {isSelected
								? 'border-[#0066CC] bg-[#0066CC] text-white'
								: 'border-slate-200 bg-white text-slate-700 hover:border-[#0066CC]/40 hover:text-[#0066CC]'}"
						>
							{isSelected
								? data.locale === 'id'
									? 'Sedang Dibuka'
									: 'Inspecting'
								: data.locale === 'id'
									? 'Kelola Denah'
									: 'Manage Seats'}
						</a>
					</div>
				{/each}
			</div>
		</section>

		<!-- Kolom Kanan: Inspektor Denah Kursi Interaktif (Sticky di Desktop, Tetap Terbuka Saat Klik) -->
		<section class="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4 lg:sticky lg:top-20 lg:col-span-7">
			{#if data.inspected}
				{@const inspectId = data.inspected.vehicle.id}
				<div class="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-3">
					<div class="space-y-0.5">
						<h2 class="text-base font-bold text-slate-900">
							{data.inspected.vehicle.code} · {data.inspected.vehicle.name}
						</h2>
						<div class="flex flex-wrap items-center gap-2 text-xs font-semibold tabular-nums">
							<span class="text-emerald-700">
								{inspectedStats.active} {data.locale === 'id' ? 'Aktif' : 'Active'}
							</span>
							<span class="text-slate-500">·</span>
							<span class="text-slate-600">
								{inspectedStats.inactive} {data.locale === 'id' ? 'Nonaktif' : 'Inactive'}
							</span>
							<span class="text-slate-500">·</span>
							<span class="text-slate-600">
								{inspectedStats.total} {data.locale === 'id' ? 'Total' : 'Total'}
							</span>
						</div>
					</div>

					<div class="flex items-center gap-2">
						{#if inactiveSeatIds.length > 0}
							<form
								method="POST"
								action={`?/bulkToggleSeats&inspect=${inspectId}`}
								use:enhance={() => {
									pendingBulk = true;
									return async ({ result, update }) => {
										pendingBulk = false;
										if (result.type === 'success') {
											selectedSeatIds = [];
											showToast(
												data.locale === 'id'
													? 'Seluruh kursi nonaktif berhasil diaktifkan kembali.'
													: 'All inactive seats re-enabled.'
											);
										}
										await update({ reset: false });
									};
								}}
							>
								<input type="hidden" name="seatIdsJson" value={JSON.stringify(inactiveSeatIds)} />
								<input type="hidden" name="isActive" value="true" />
								<button
									type="submit"
									disabled={pendingBulk}
									class="min-h-[36px] rounded-xl border border-emerald-200 bg-emerald-50 px-3 text-xs font-semibold text-emerald-800 transition-colors hover:bg-emerald-100 disabled:opacity-50"
								>
									{data.locale === 'id' ? 'Aktifkan Semua' : 'Enable All'}
								</button>
							</form>
						{/if}

						<a
							href="/admin/vehicles"
							data-sveltekit-noscroll
							aria-label={data.locale === 'id' ? 'Tutup panel denah kursi' : 'Close seat map panel'}
							class="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 no-underline transition-colors hover:bg-slate-50"
						>
							<X class="h-4 w-4" aria-hidden="true" />
						</a>
					</div>
				</div>

				<!-- Segmented Control: Mode 1-Klik vs Mode Pilih Banyak -->
				<div class="flex flex-wrap items-center justify-between gap-3">
					<div
						role="tablist"
						aria-label={data.locale === 'id' ? 'Mode kelola kursi' : 'Seat editing mode'}
						class="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-1"
					>
						<button
							type="button"
							role="tab"
							aria-selected={editMode === 'instant'}
							onclick={() => {
								editMode = 'instant';
								selectedSeatIds = [];
							}}
							class="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors {editMode === 'instant'
								? 'bg-white text-[#0066CC] shadow-xs'
								: 'text-slate-600 hover:text-slate-900'}"
						>
							<MousePointerClick class="h-3.5 w-3.5" aria-hidden="true" />
							<span>{data.locale === 'id' ? 'Mode 1-Klik' : '1-Click Mode'}</span>
						</button>
						<button
							type="button"
							role="tab"
							aria-selected={editMode === 'batch'}
							onclick={() => (editMode = 'batch')}
							class="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors {editMode === 'batch'
								? 'bg-white text-[#0066CC] shadow-xs'
								: 'text-slate-600 hover:text-slate-900'}"
						>
							<CheckSquare class="h-3.5 w-3.5" aria-hidden="true" />
							<span>{data.locale === 'id' ? 'Pilih Banyak (Massal)' : 'Multi-Select Batch'}</span>
						</button>
					</div>

					<p class="text-xs text-slate-600">
						{#if editMode === 'instant'}
							{data.locale === 'id'
								? 'Klik kursi untuk aktif/nonaktif langsung tanpa menutup panel.'
								: 'Click any seat to toggle immediately without closing the panel.'}
						{:else}
							{data.locale === 'id'
								? 'Klik atau Shift+Klik beberapa kursi, lalu simpan sekaligus (ESC batal).'
								: 'Click or Shift+Click multiple seats, then apply in one batch (ESC clears).'}
						{/if}
					</p>
				</div>

				<!-- Bar Aksi Batch (tampil saat Mode Pilih Banyak) -->
				{#if editMode === 'batch'}
					<div class="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#0066CC]/25 bg-[#0066CC]/5 px-3.5 py-2.5">
						<span class="tabular-nums text-xs font-bold text-[#0066CC]">
							{data.locale === 'id'
								? `${selectedSeatIds.length} kursi dipilih`
								: `${selectedSeatIds.length} seat(s) selected`}
						</span>
						<div class="flex flex-wrap items-center gap-2">
							<form
								method="POST"
								action={`?/bulkToggleSeats&inspect=${inspectId}`}
								use:enhance={() => {
									pendingBulk = true;
									return async ({ result, update }) => {
										pendingBulk = false;
										if (result.type === 'success') {
											const count = selectedSeatIds.length;
											selectedSeatIds = [];
											showToast(
												data.locale === 'id'
													? `${count} kursi berhasil diaktifkan.`
													: `${count} seat(s) enabled.`
											);
										}
										await update({ reset: false });
									};
								}}
							>
								<input type="hidden" name="seatIdsJson" value={JSON.stringify(selectedSeatIds)} />
								<input type="hidden" name="isActive" value="true" />
								<button
									type="submit"
									disabled={selectedSeatIds.length === 0 || pendingBulk}
									class="min-h-[36px] rounded-xl bg-emerald-700 px-3 text-xs font-semibold text-white transition-colors hover:bg-emerald-800 disabled:opacity-45"
								>
									{data.locale === 'id' ? 'Aktifkan Terpilih' : 'Enable Selected'}
								</button>
							</form>

							<form
								method="POST"
								action={`?/bulkToggleSeats&inspect=${inspectId}`}
								use:enhance={() => {
									pendingBulk = true;
									return async ({ result, update }) => {
										pendingBulk = false;
										if (result.type === 'success') {
											const count = selectedSeatIds.length;
											selectedSeatIds = [];
											showToast(
												data.locale === 'id'
													? `${count} kursi berhasil dinonaktifkan.`
													: `${count} seat(s) disabled.`
											);
										}
										await update({ reset: false });
									};
								}}
							>
								<input type="hidden" name="seatIdsJson" value={JSON.stringify(selectedSeatIds)} />
								<input type="hidden" name="isActive" value="false" />
								<button
									type="submit"
									disabled={selectedSeatIds.length === 0 || pendingBulk}
									class="min-h-[36px] rounded-xl border border-red-200 bg-red-50 px-3 text-xs font-semibold text-red-700 transition-colors hover:bg-red-100 disabled:opacity-45"
								>
									{data.locale === 'id' ? 'Nonaktifkan Terpilih' : 'Disable Selected'}
								</button>
							</form>

							{#if selectedSeatIds.length > 0}
								<button
									type="button"
									onclick={() => {
										selectedSeatIds = [];
										lastSelectedSeatIndex = null;
									}}
									class="min-h-[36px] rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
								>
									{data.locale === 'id' ? 'Batal Pilih' : 'Clear'}
								</button>
							{/if}
						</div>
					</div>
				{/if}

				<!-- Legenda Warna & Status Ramah Buta Warna -->
				<div class="flex flex-wrap items-center gap-3 text-[11px] font-semibold text-slate-600">
					<span class="inline-flex items-center gap-1.5">
						<span class="h-3 w-3 rounded border border-indigo-300 bg-indigo-50"></span>
						{t(data.locale, 'seatClass.executive')}
					</span>
					<span class="inline-flex items-center gap-1.5">
						<span class="h-3 w-3 rounded border border-amber-300 bg-amber-50"></span>
						{t(data.locale, 'seatClass.business')}
					</span>
					<span class="inline-flex items-center gap-1.5">
						<span class="h-3 w-3 rounded border border-[#0066CC]/40 bg-[#0066CC]/10"></span>
						{t(data.locale, 'seatClass.economy')}
					</span>
					<span class="inline-flex items-center gap-1.5">
						<span class="inline-flex h-3.5 w-3.5 items-center justify-center rounded border border-dashed border-slate-400 bg-slate-100 text-[9px] text-slate-600">×</span>
						{data.locale === 'id' ? 'Nonaktif (Tidak Dijual)' : 'Inactive (Disabled)'}
					</span>
				</div>

				<!-- Kanvas Denah Kabin -->
				<div class="space-y-2 rounded-2xl border border-slate-200 bg-slate-50 p-4">
					<div class="rounded-xl bg-slate-200/80 py-2 text-center text-xs font-semibold text-slate-700">
						{data.locale === 'id' ? 'Depan / Pengemudi' : 'Front / Driver'}
					</div>

					<div class="space-y-2 pt-1">
						{#each inspectedGridRows as [rowNum, rowSeats] (rowNum)}
							{@const rowHasActive = rowSeats.some((s) => s.isActive)}
							{@const rowSeatIds = rowSeats.map((s) => s.id)}
							<div class="flex items-center justify-between gap-2">
								<!-- Tombol Cepat Toggle 1 Baris -->
								<form
									method="POST"
									action={`?/bulkToggleSeats&inspect=${inspectId}`}
									use:enhance={() => {
										pendingBulk = true;
										return async ({ result, update }) => {
											pendingBulk = false;
											if (result.type === 'success') {
												showToast(
													data.locale === 'id'
														? `Baris ${rowNum} berhasil ${rowHasActive ? 'dinonaktifkan' : 'diaktifkan'}.`
														: `Row ${rowNum} ${rowHasActive ? 'disabled' : 'enabled'}.`
												);
											}
											await update({ reset: false });
										};
									}}
									class="shrink-0"
								>
									<input type="hidden" name="seatIdsJson" value={JSON.stringify(rowSeatIds)} />
									<input type="hidden" name="isActive" value={String(!rowHasActive)} />
									<button
										type="submit"
										disabled={pendingBulk}
										title={data.locale === 'id'
											? `${rowHasActive ? 'Nonaktifkan' : 'Aktifkan'} seluruh Baris ${rowNum}`
											: `${rowHasActive ? 'Disable' : 'Enable'} all seats in Row ${rowNum}`}
										class="min-h-[36px] min-w-[42px] rounded-lg border border-slate-200 bg-white px-2 font-mono text-[11px] font-semibold text-slate-600 transition-colors hover:border-[#0066CC]/40 hover:text-[#0066CC] disabled:opacity-50"
									>
										B{rowNum}
									</button>
								</form>

								<!-- Kursi dalam Baris -->
								<div class="flex flex-1 items-center justify-center gap-2">
									{#each rowSeats as seat (seat.id)}
										{@const isBatchSelected = selectedSet.has(seat.id)}
										{@const isBusy = pendingSeatId === seat.id}

										{#if editMode === 'instant'}
											<form
												method="POST"
												action={`?/toggleSeat&inspect=${inspectId}`}
												use:enhance={() => {
													pendingSeatId = seat.id;
													return async ({ result, update }) => {
														pendingSeatId = null;
														if (result.type === 'success') {
															showToast(
																data.locale === 'id'
																	? `Kursi ${seat.seatLabel} sekarang ${!seat.isActive ? 'Aktif' : 'Nonaktif'}.`
																	: `Seat ${seat.seatLabel} is now ${!seat.isActive ? 'Active' : 'Inactive'}.`
															);
														}
														await update({ reset: false });
													};
												}}
											>
												<input type="hidden" name="seatId" value={seat.id} />
												<input type="hidden" name="isActive" value={String(!seat.isActive)} />
												<button
													type="submit"
													disabled={isBusy}
													aria-pressed={seat.isActive}
													title={`${seat.seatLabel} · ${t(data.locale, `seatClass.${seat.seatClass}`)} · ${seat.isActive ? (data.locale === 'id' ? 'Aktif — klik untuk nonaktifkan' : 'Active — click to disable') : (data.locale === 'id' ? 'Nonaktif — klik untuk aktifkan' : 'Inactive — click to enable')}`}
													class="flex min-h-[44px] min-w-[54px] flex-col items-center justify-center rounded-xl border px-2 py-1 text-xs font-bold transition-colors hover:opacity-85 disabled:opacity-50 {seatClassTone(seat.seatClass, seat.isActive, false)}"
												>
													<span class="flex items-center gap-0.5 font-mono leading-tight">
														{#if !seat.isActive}
															<X class="h-3 w-3 shrink-0" aria-hidden="true" />
														{/if}
														<span>{seat.seatLabel}</span>
													</span>
													<span class="text-[10px] font-medium leading-tight opacity-85">
														{seat.isActive ? t(data.locale, `seatClass.${seat.seatClass}`).slice(0, 3) : 'Off'}
													</span>
												</button>
											</form>
										{:else}
											<button
												type="button"
												aria-pressed={isBatchSelected}
												onclick={(e) => toggleBatchSeat(seat.id, e.shiftKey)}
												title={`${seat.seatLabel} · ${t(data.locale, `seatClass.${seat.seatClass}`)} · ${seat.isActive ? (data.locale === 'id' ? 'Aktif' : 'Active') : (data.locale === 'id' ? 'Nonaktif' : 'Inactive')}`}
												class="flex min-h-[44px] min-w-[54px] flex-col items-center justify-center rounded-xl border px-2 py-1 text-xs font-bold transition-colors hover:opacity-90 {seatClassTone(seat.seatClass, seat.isActive, isBatchSelected)}"
											>
												<span class="flex items-center gap-0.5 font-mono leading-tight">
													{#if !seat.isActive && !isBatchSelected}
														<X class="h-3 w-3 shrink-0" aria-hidden="true" />
													{/if}
													<span>{seat.seatLabel}</span>
												</span>
												<span class="text-[10px] font-medium leading-tight opacity-85">
													{seat.isActive ? t(data.locale, `seatClass.${seat.seatClass}`).slice(0, 3) : 'Off'}
												</span>
											</button>
										{/if}

										{#if data.inspected.vehicle.layoutAisleAfter && seat.columnNumber === data.inspected.vehicle.layoutAisleAfter}
											<span class="w-4 text-center text-xs text-slate-500" aria-hidden="true">·</span>
										{/if}
									{/each}
								</div>
							</div>
						{/each}
					</div>
				</div>
			{:else}
				<div class="flex min-h-[260px] flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-6 text-center">
					<MousePointerClick class="mb-2 h-8 w-8 text-[#0066CC]" aria-hidden="true" />
					<p class="text-sm font-bold text-slate-900">
						{data.locale === 'id' ? 'Pilih Armada untuk Mengelola Denah Kursi' : 'Select a Vehicle to Manage Seat Map'}
					</p>
					<p class="mt-1 max-w-sm text-xs text-slate-600">
						{data.locale === 'id'
							? 'Klik tombol "Kelola Denah" pada salah satu armada di daftar. Panel ini akan tetap terbuka saat Anda mengaktifkan atau menonaktifkan kursi.'
							: 'Click "Manage Seats" on any vehicle in the list. This panel stays open while you toggle individual or multiple seats.'}
					</p>
				</div>
			{/if}
		</section>
	</div>
</AdminShell>

<AdminToast
	message={toastState?.message ?? null}
	tone={toastState?.tone ?? 'success'}
	onDismiss={() => (toastState = null)}
	closeLabel={t(data.locale, 'common.close')}
/>

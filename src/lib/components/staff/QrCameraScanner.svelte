<!-- Copyright (C) 2026 Transport Reservation Contributors -->
<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->

<script lang="ts">
	import { onDestroy, onMount } from 'svelte';
	type JsQrFn = typeof import('jsqr').default;
	let cachedJsQr: JsQrFn | null = null;

	async function loadJsQr(): Promise<JsQrFn> {
		if (!cachedJsQr) {
			const mod = await import('jsqr');
			cachedJsQr = mod.default;
		}
		return cachedJsQr;
	}
	import {
		AlertCircle,
		Camera,
		CameraOff,
		FlipHorizontal2,
		ImageUp,
		RefreshCw
	} from '@lucide/svelte';
	import type { Locale } from '#lib/domain/types.ts';

	interface Props {
		locale: Locale;
		onDetected: (code: string) => void;
	}

	let { locale, onDetected }: Props = $props();

	let secureContextOk = $state(true);
	let hasMediaDevices = $state(false);
	let cameraActive = $state(false);
	let starting = $state(false);
	let mirrored = $state(false);
	let devices = $state<MediaDeviceInfo[]>([]);
	let selectedDeviceId = $state('');
	let cameraError = $state<string | null>(null);
	let scanStatus = $state<string | null>(null);
	let videoEl: HTMLVideoElement | undefined = $state();
	let fileInputEl: HTMLInputElement | undefined = $state();

	let mediaStream: MediaStream | null = null;
	let scanTimer: ReturnType<typeof setTimeout> | undefined;
	let offscreenCanvas: HTMLCanvasElement | null = null;
	let offscreenCtx: CanvasRenderingContext2D | null = null;

	type NativeBarcodeDetector = {
		detect: (src: HTMLVideoElement | ImageBitmap | HTMLCanvasElement) => Promise<Array<{ rawValue?: string }>>;
	};
	let nativeDetector: NativeBarcodeDetector | null = null;

	onMount(() => {
		if (typeof window === 'undefined') return;
		secureContextOk = Boolean(window.isSecureContext);
		hasMediaDevices = Boolean(navigator.mediaDevices?.getUserMedia);

		if ('BarcodeDetector' in window) {
			try {
				const Ctor = (
					window as unknown as {
						BarcodeDetector: new (opts: { formats: string[] }) => NativeBarcodeDetector;
					}
				).BarcodeDetector;
				nativeDetector = new Ctor({ formats: ['qr_code'] });
			} catch {
				nativeDetector = null;
			}
		}

		if (hasMediaDevices) {
			void refreshCameraList();
		}
	});

	async function refreshCameraList() {
		if (!navigator.mediaDevices?.enumerateDevices) return;
		try {
			const all = await navigator.mediaDevices.enumerateDevices();
			const cams = all.filter((d) => d.kind === 'videoinput');
			devices = cams;
			if (!selectedDeviceId && cams.length > 0 && cams[0].deviceId) {
				// Prefer rear/environment camera if labeled, otherwise first available (laptop/USB webcam)
				const rear = cams.find((c) => /back|rear|environment/i.test(c.label));
				selectedDeviceId = (rear ?? cams[0]).deviceId;
			}
		} catch {
			// Ignore enumerate errors before permission
		}
	}

	function stopCamera() {
		cameraActive = false;
		starting = false;
		if (scanTimer) {
			clearTimeout(scanTimer);
			scanTimer = undefined;
		}
		if (mediaStream) {
			for (const track of mediaStream.getTracks()) {
				track.stop();
			}
			mediaStream = null;
		}
		if (videoEl) {
			videoEl.srcObject = null;
		}
	}

	function formatCameraError(err: unknown): string {
		const name = err instanceof Error ? err.name : '';
		if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
			return locale === 'id'
				? 'Izin kamera ditolak browser. Aktifkan izin kamera pada ikon gembok di bilah alamat lalu coba lagi.'
				: 'Camera permission denied. Allow camera access from the address bar icon and try again.';
		}
		if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
			return locale === 'id'
				? 'Kamera tidak ditemukan pada perangkat ini. Pastikan webcam bawaan atau kamera USB terpasang.'
				: 'No camera detected on this device. Ensure a built-in or USB webcam is connected.';
		}
		if (name === 'NotReadableError' || name === 'TrackStartError') {
			return locale === 'id'
				? 'Kamera sedang digunakan aplikasi lain. Tutup aplikasi video lain atau pilih kamera berbeda.'
				: 'Camera is busy in another app. Close other video apps or select a different camera.';
		}
		return locale === 'id'
			? 'Gagal membuka kamera. Anda tetap dapat memilih kamera lain atau memindai dari file gambar QR.'
			: 'Could not start camera. Try selecting another camera or scanning from a QR image file.';
	}

	async function openStream(deviceId?: string): Promise<MediaStream> {
		if (deviceId) {
			try {
				return await navigator.mediaDevices.getUserMedia({
					video: { deviceId: { exact: deviceId }, width: { ideal: 1280 }, height: { ideal: 720 } },
					audio: false
				});
			} catch {
				// Fallback to loose deviceId constraint if exact resolution fails
				return await navigator.mediaDevices.getUserMedia({
					video: { deviceId: { ideal: deviceId } },
					audio: false
				});
			}
		}
		// Initial desktop + mobile universal strategy: prefer environment on phones, seamlessly accept laptop/USB webcams
		try {
			return await navigator.mediaDevices.getUserMedia({
				video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
				audio: false
			});
		} catch {
			return await navigator.mediaDevices.getUserMedia({
				video: true,
				audio: false
			});
		}
	}

	async function decodeFrame(video: HTMLVideoElement): Promise<string | null> {
		if (video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0) {
			return null;
		}

		// 1. Fast native BarcodeDetector when available
		if (nativeDetector) {
			try {
				const codes = await nativeDetector.detect(video);
				const val = codes[0]?.rawValue?.trim();
				if (val) return val;
			} catch {
				// Fall through to pure-JS jsQR decoder
			}
		}

		// 2. Universal pure-JS jsQR fallback (works on Linux/Windows/macOS Firefox, Brave, Chrome, Edge, Safari)
		const maxDim = 640;
		const scale = Math.min(1, maxDim / Math.max(video.videoWidth, video.videoHeight));
		const w = Math.max(1, Math.round(video.videoWidth * scale));
		const h = Math.max(1, Math.round(video.videoHeight * scale));

		if (!offscreenCanvas) {
			offscreenCanvas = document.createElement('canvas');
			offscreenCtx = offscreenCanvas.getContext('2d', { willReadFrequently: true });
		}
		if (!offscreenCtx) return null;

		if (offscreenCanvas.width !== w || offscreenCanvas.height !== h) {
			offscreenCanvas.width = w;
			offscreenCanvas.height = h;
		}

		offscreenCtx.drawImage(video, 0, 0, w, h);
		const imgData = offscreenCtx.getImageData(0, 0, w, h);
		const jsQR = await loadJsQr();
		const decoded = jsQR(imgData.data, w, h, { inversionAttempts: 'attemptBoth' });
		return decoded?.data?.trim() || null;
	}

	async function startCamera(overrideDeviceId?: string) {
		cameraError = null;
		scanStatus = null;

		if (!secureContextOk) {
			cameraError =
				locale === 'id'
					? 'Akses kamera browser memerlukan koneksi HTTPS atau localhost. Gunakan tombol Pindai File Gambar QR di bawah jika mengakses via HTTP LAN.'
					: 'Browser camera access requires HTTPS or localhost. Use the Scan QR Image File button below on plain HTTP LAN.';
			return;
		}

		if (!hasMediaDevices) {
			cameraError =
				locale === 'id'
					? 'Browser ini tidak mendukung akses kamera WebRTC. Gunakan tombol Pindai File Gambar QR.'
					: 'This browser does not support WebRTC camera access. Use Scan QR Image File instead.';
			return;
		}

		stopCamera();
		starting = true;

		try {
			const stream = await openStream(overrideDeviceId || selectedDeviceId || undefined);
			mediaStream = stream;

			// Sync active deviceId and refresh labels now that permission is granted
			const activeTrack = stream.getVideoTracks()[0];
			const activeSettings = activeTrack?.getSettings?.();
			if (activeSettings?.deviceId) {
				selectedDeviceId = activeSettings.deviceId;
			}
			await refreshCameraList();

			cameraActive = true;
			starting = false;
			scanStatus =
				locale === 'id'
					? 'Arahkan kode QR e-tiket ke dalam kotak bidik...'
					: 'Align the e-ticket QR code inside the viewfinder...';

			// Wait one tick for <video> element to mount
			await new Promise((r) => setTimeout(r, 40));

			if (videoEl && mediaStream) {
				videoEl.srcObject = mediaStream;
				await videoEl.play();
				scheduleNextScan();
			}
		} catch (err) {
			stopCamera();
			cameraError = formatCameraError(err);
		}
	}

	function scheduleNextScan() {
		if (!cameraActive) return;
		scanTimer = setTimeout(async () => {
			if (!cameraActive || !videoEl) return;
			try {
				const raw = await decodeFrame(videoEl);
				if (raw) {
					scanStatus =
						locale === 'id' ? `QR terdeteksi: ${raw}` : `QR detected: ${raw}`;
					stopCamera();
					onDetected(raw);
					return;
				}
			} catch {
				// Ignore transient frame decode errors
			}
			scheduleNextScan();
		}, 160);
	}

	async function handleDeviceChange(event: Event) {
		const target = event.currentTarget as HTMLSelectElement;
		selectedDeviceId = target.value;
		if (cameraActive) {
			await startCamera(selectedDeviceId);
		}
	}

	async function handleImageUpload(event: Event) {
		cameraError = null;
		const input = event.currentTarget as HTMLInputElement;
		const file = input.files?.[0];
		if (!file) return;

		try {
			const url = URL.createObjectURL(file);
			try {
				const img = new Image();
				await new Promise<void>((resolve, reject) => {
					img.onload = () => resolve();
					img.onerror = () => reject(new Error('Image load failed'));
					img.src = url;
				});

				const maxDim = 1200;
				const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
				const w = Math.max(1, Math.round(img.naturalWidth * scale));
				const h = Math.max(1, Math.round(img.naturalHeight * scale));
				const canvas = document.createElement('canvas');
				canvas.width = w;
				canvas.height = h;
				const ctx = canvas.getContext('2d', { willReadFrequently: true });
				if (!ctx) throw new Error('Canvas unavailable');
				ctx.drawImage(img, 0, 0, w, h);
				const imgData = ctx.getImageData(0, 0, w, h);
				const jsQR = await loadJsQr();
				const decoded = jsQR(imgData.data, w, h, { inversionAttempts: 'attemptBoth' });

				if (decoded?.data?.trim()) {
					const raw = decoded.data.trim();
					scanStatus = locale === 'id' ? `QR terbaca dari gambar: ${raw}` : `QR read from image: ${raw}`;
					onDetected(raw);
				} else {
					cameraError =
						locale === 'id'
							? 'Kode QR tidak ditemukan pada gambar tersebut. Pastikan gambar tajam dan tidak terpotong.'
							: 'No QR code found in that image. Make sure the QR code is sharp and uncropped.';
				}
			} finally {
				URL.revokeObjectURL(url);
			}
		} catch {
			cameraError =
				locale === 'id'
					? 'Gagal membaca file gambar QR.'
					: 'Failed to read QR image file.';
		} finally {
			input.value = '';
		}
	}

	onDestroy(stopCamera);
</script>

<div class="space-y-3 border-t border-slate-200 pt-4">
	<div class="flex flex-wrap items-center justify-between gap-2">
		<p class="text-xs font-semibold text-slate-700">
			{locale === 'id'
				? 'Pindai QR Kamera (Webcam Laptop, Kamera USB, atau HP)'
				: 'Camera QR Scanner (Laptop Webcam, External USB, or Mobile)'}
		</p>
		{#if devices.length > 0}
			<span class="text-[11px] text-slate-600">
				{locale === 'id'
					? `${devices.length} kamera terdeteksi`
					: `${devices.length} camera(s) detected`}
			</span>
		{/if}
	</div>

	{#if cameraError}
		<div
			role="alert"
			class="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900"
		>
			<AlertCircle class="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
			<span>{cameraError}</span>
		</div>
	{/if}

	{#if scanStatus && !cameraActive}
		<p role="status" class="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-medium text-emerald-900">
			{scanStatus}
		</p>
	{/if}

	<!-- Camera selector when multiple devices (e.g. built-in webcam + external USB webcam) exist -->
	{#if devices.length > 0}
		<div class="flex items-center gap-2">
			<label for="qr-camera-select" class="sr-only">
				{locale === 'id' ? 'Pilih Kamera' : 'Select Camera'}
			</label>
			<select
				id="qr-camera-select"
				value={selectedDeviceId}
				onchange={handleDeviceChange}
				class="min-h-[40px] flex-1 rounded-xl border border-slate-300 bg-white px-3 text-xs font-medium text-slate-900 focus:border-[#0066CC] focus:outline-none"
			>
				{#each devices as cam, idx (cam.deviceId || idx)}
					<option value={cam.deviceId}>
						{cam.label ||
							(locale === 'id' ? `Kamera ${idx + 1}` : `Camera ${idx + 1}`)}
					</option>
				{/each}
			</select>
			<button
				type="button"
				onclick={refreshCameraList}
				title={locale === 'id' ? 'Segarkan daftar kamera' : 'Refresh camera list'}
				aria-label={locale === 'id' ? 'Segarkan daftar kamera' : 'Refresh camera list'}
				class="inline-flex h-[40px] w-[40px] shrink-0 items-center justify-center rounded-xl border border-slate-300 bg-slate-50 text-slate-700 transition-colors hover:border-[#0066CC] hover:bg-[#EFF6FF] hover:text-[#004C99]"
			>
				<RefreshCw class="h-4 w-4" aria-hidden="true" />
			</button>
		</div>
	{/if}

	{#if !cameraActive}
		<div class="grid grid-cols-1 gap-2 sm:grid-cols-2">
			<button
				type="button"
				disabled={starting}
				onclick={() => startCamera()}
				class="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[#0066CC] bg-[#EFF6FF] px-4 text-xs font-semibold text-[#004C99] transition-colors hover:bg-[#DBEAFE] disabled:opacity-60"
			>
				<Camera class="h-4 w-4" aria-hidden="true" />
				<span>
					{starting
						? locale === 'id'
							? 'Membuka Kamera...'
							: 'Opening Camera...'
						: locale === 'id'
							? 'Buka Kamera Pindai QR'
							: 'Open QR Camera Scanner'}
				</span>
			</button>

			<button
				type="button"
				onclick={() => fileInputEl?.click()}
				class="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-xs font-semibold text-slate-800 transition-colors hover:border-[#0066CC] hover:bg-[#EFF6FF] hover:text-[#004C99]"
			>
				<ImageUp class="h-4 w-4" aria-hidden="true" />
				<span>
					{locale === 'id' ? 'Pindai dari Gambar QR' : 'Scan from QR Image'}
				</span>
			</button>
		</div>
	{:else}
		<div class="space-y-2.5">
			<div class="relative overflow-hidden rounded-2xl bg-slate-950">
				<video
					bind:this={videoEl}
					class="aspect-video w-full object-cover {mirrored ? '-scale-x-100' : ''}"
					muted
					playsinline
					autoplay
				></video>
				<!-- Crisp viewfinder frame -->
				<div class="pointer-events-none absolute inset-0 flex items-center justify-center" aria-hidden="true">
					<div class="h-44 w-44 rounded-2xl border-2 border-white/90 shadow-[0_0_0_9999px_rgba(0,0,0,0.35)]"></div>
				</div>
				{#if scanStatus}
					<div class="absolute right-3 bottom-3 left-3 rounded-lg bg-slate-950/80 px-3 py-1.5 text-center text-xs font-medium text-white">
						{scanStatus}
					</div>
				{/if}
			</div>

			<div class="flex flex-wrap gap-2">
				<button
					type="button"
					onclick={() => (mirrored = !mirrored)}
					class="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800 transition-colors hover:border-[#0066CC] hover:bg-[#EFF6FF] hover:text-[#004C99]"
				>
					<FlipHorizontal2 class="h-4 w-4" aria-hidden="true" />
					<span>{locale === 'id' ? 'Balik Cermin' : 'Mirror View'}</span>
				</button>
				<button
					type="button"
					onclick={stopCamera}
					class="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3 text-xs font-semibold text-red-800 transition-colors hover:bg-red-100"
				>
					<CameraOff class="h-4 w-4" aria-hidden="true" />
					<span>{locale === 'id' ? 'Tutup Kamera' : 'Stop Camera'}</span>
				</button>
			</div>
		</div>
	{/if}

	<input
		bind:this={fileInputEl}
		type="file"
		accept="image/*"
		onchange={handleImageUpload}
		class="hidden"
		aria-hidden="true"
	/>
</div>

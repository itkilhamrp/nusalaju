# Konvensi Kode, Error Code & Lisensi (`CONVENTIONS.md`)

## 1. Konvensi SvelteKit 3, Svelte 5 & TypeScript 6

- Konfigurasi SvelteKit berada di `vite.config.ts` (`sveltekit({ adapter: adapter(), compilerOptions: { runes: true } })`); tidak ada `svelte.config.js`.
- Import internal menggunakan `#lib/*` (dari `package.json#imports`) dengan **ekstensi file eksplisit** (`.ts`, `.svelte`).
- Menggunakan `$app/env` (bukan `$app/environment`), `$app/state` (bukan `$app/stores`), `refreshAll()` (bukan `invalidateAll()`), dan tipe hook dari `@sveltejs/kit/hooks`.
- Pada endpoint SvelteKit (`+server.ts`), helper non-HTTP yang diekspor untuk pengujian unit wajib diawali garis bawah (`_`), misalnya `export function _sanitizeCsvCell`.
- Tidak ada akses `process.env` langsung di luar `src/lib/server/config/env.ts` (skrip CLI juga mengimpor `getEnv()`).

## 2. Konvensi UI/UX & Aksesibilitas (Konsta UI v5 + WCAG 2.2 AA)

- Menggunakan Konsta UI v5 (`theme="ios"`) + Tailwind CSS v4 (CSS-first di `src/app.css`).
- Token warna utama: Biru iOS `#0066CC` (`5.57:1`), oranye harga/CTA `#C2410C` (`5.18:1`), dan footer navy `#1C2930`.
- Seluruh `:focus-visible` global berada dalam `@layer base` agar tidak menimbulkan *double outline* pada input Konsta UI.
- Gunakan permukaan hover solid buram (*opaque*) dengan kontras teks tinggi; hindari *translucent hover* yang menurunkan rasio kontras.

## 3. Daftar Error Code Aplikasi (`AppError`)

Seluruh error terstruktur menggunakan `AppError` (`src/lib/server/errors.ts`) dengan terjemahan 1-ke-1 di `src/lib/i18n/id.json` & `en.json`:

- **Autentikasi & Otorisasi**: `UNAUTHENTICATED`, `FORBIDDEN`, `INVALID_CREDENTIALS`, `ACCOUNT_LOCKED`, `EMAIL_TAKEN`, `PASSWORD_MISMATCH`, `PASSWORD_SAME_AS_CURRENT`, `LAST_SUPER_ADMIN`, `RATE_LIMITED`.
- **Pemesanan, Pembayaran & Check-In**: `VALIDATION_FAILED`, `NOT_FOUND`, `CONFLICT`, `SEAT_UNAVAILABLE`, `TRIP_NOT_BOOKABLE`, `HOLD_EXPIRED`, `BOOKING_STATE_INVALID`, `BOOKING_NOT_CANCELLABLE`, `BANK_NOT_CONFIGURED`, `PAYMENT_PROOF_INVALID`, `TICKET_ALREADY_CHECKED_IN`, `TICKET_NOT_VALID`.
- **Live Chat Customer Service**: `ACTIVE_SUPPORT_TICKET_EXISTS`, `TICKET_NOT_CLAIMED`, `TICKET_ALREADY_CLAIMED`, `TICKET_ASSIGNED_TO_OTHER`, `TICKET_CLOSED`, `TICKET_ALREADY_RATED`, `SUPPORT_SELF_CLAIM_FORBIDDEN`, `TAKEOVER_REQUEST_PENDING`, `TAKEOVER_REQUEST_NOT_FOUND`, `TAKEOVER_ESCALATION_NOT_READY`.
- **Super Admin & Sistem**: `SQL_QUERY_FORBIDDEN`, `SHELL_COMMAND_UNKNOWN`, `INTERNAL` (serta respons `503` dengan kode `MAINTENANCE_MODE` saat Mode Pemeliharaan aktif).

## 4. Lisensi & Header Otomatis

- Lisensi proyek: **GNU AGPL-3.0-or-later** (`LICENSE`).
- Setiap berkas kode sumber wajib diawali header SPDX:
  ```text
  Copyright (C) 2026 Transport Reservation Contributors
  SPDX-License-Identifier: AGPL-3.0-or-later
  ```
- Dikelola otomatis lewat `pnpm run license:add` dan diverifikasi di CI melalui `pnpm run license:check`.

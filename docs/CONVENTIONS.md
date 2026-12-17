# Konvensi Kode, Error Code & Lisensi (`CONVENTIONS.md`)

## Konvensi SvelteKit 3 & TypeScript

- Konfigurasi SvelteKit berada di `vite.config.ts` (`sveltekit({ adapter: adapter(), compilerOptions: { runes: true } })`); tidak ada `svelte.config.js`.
- Import internal menggunakan `#lib/*` (dari `package.json#imports`) dengan **ekstensi file eksplisit** (`.ts`, `.svelte`).
- Menggunakan `$app/env` (bukan `$app/environment`), `$app/state` (bukan `$app/stores`), dan tipe hook dari `@sveltejs/kit/hooks`.
- Tidak ada akses `process.env` langsung di luar `src/lib/server/config/env.ts` dan skrip CLI.

## Daftar Error Code Aplikasi

Seluruh error terstruktur menggunakan `AppError` (`src/lib/server/errors.ts`) dan memiliki terjemahan 1-ke-1 di `src/lib/i18n/id.json` & `en.json`:

`VALIDATION_FAILED`, `UNAUTHENTICATED`, `FORBIDDEN`, `NOT_FOUND`, `INVALID_CREDENTIALS`, `ACCOUNT_LOCKED`, `EMAIL_TAKEN`, `SEAT_UNAVAILABLE`, `TRIP_NOT_BOOKABLE`, `HOLD_EXPIRED`, `BOOKING_STATE_INVALID`, `CANCELLATION_CUTOFF_PASSED`, `INVALID_FILE_TYPE`, `FILE_TOO_LARGE`, `TICKET_ALREADY_CHECKED_IN`, `TICKET_NOT_FOUND`, `LAST_ADMIN_PROTECTED`, `DUPLICATE_CODE`, `VEHICLE_SCHEDULE_CONFLICT`, `DATABASE_UNAVAILABLE`, `INTERNAL_ERROR`.

## Lisensi & Header Otomatis

- Lisensi proyek: **GNU AGPL-3.0-or-later** (`LICENSE`).
- Setiap file kode sumber wajib diawali header SPDX:
  ```text
  Copyright (C) 2026 Transport Reservation Contributors
  SPDX-License-Identifier: AGPL-3.0-or-later
  ```
- Dikelola otomatis lewat `pnpm run license:add` dan diverifikasi di CI melalui Google `addlicense` (`pnpm run license:check`).

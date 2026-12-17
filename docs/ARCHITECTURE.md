# Arsitektur Sistem & Integrasi Patroni HA (`ARCHITECTURE.md`)

Dokumen ini merangkum arsitektur lengkap **Nusalaju (`v1.0.25`)** dari lapisan domain murni, persistensi PostgreSQL 18 Patroni HA + PgBouncer, keamanan 4 peran (`customer`, `staff`, `admin`, `super_admin`), Live Chat CS real-time (SSE), hingga pipeline rilis kontainer Podman OCI.

## 1. Lapisan Modular

1. **Pure Domain (`src/lib/domain/`)**: Fungsi murni deterministik tanpa I/O (transisi state booking, perhitungan harga IDR integer, refund, ketersediaan kursi, kode booking/tiket, konversi zona waktu IANA, semver, generator layout kursi, sanitasi nomor HP `phone.ts`, kasir tunai `cash-register.ts`, state machine CS `support-lifecycle.ts`, FAQ inline `support-faq.ts`, sanitasi CSV & redirect).
2. **Server Infrastructure (`src/lib/server/`)**:
   - `config/env.ts`: Validasi tunggal Zod v4 untuk seluruh variabel lingkungan (termasuk dukungan `*_FILE` dan auto-load `.env` lokal non-produksi).
   - `db/client.ts` & `db/retry.ts`: Dua pool `postgres.js` (`DATABASE_URL` RW + `DATABASE_URL_RO` RO opsional) dengan `prepare: false` untuk PgBouncer `pool_mode = transaction`, retry transien failover Patroni (`57P01`, `57P03`, `25006`, `40001`, `40P01`, `ECONNREFUSED`), serta fallback otomatis RO ke RW.
   - `auth/`: Hashing kata sandi `scrypt` OWASP (`N=32768, r=8, p=3`), token sesi SHA-256 (`locals.sessionId`), lockout 5 kegagalan/15 menit, dan guard RBAC 4 peran.
   - `security/rate-limit.ts`: *Sliding-window rate limiter* in-memory lengkap dengan snapshot inspeksi bucket aktif dan penghapusan bucket selektif/global untuk Super Admin.
   - `repositories/`: Interface tunggal `AppRepository` dengan paritas penuh antara `memory/` dan `postgres/`.
   - `services/`: Orkestrasi bisnis, validasi Zod v4, audit log, unggahan bukti bayar ke `DATA_DIR/payment-proofs` (magic bytes + konversi WebP `sharp` + strip EXIF), sweeper 30 detik, pengecekan rilis GitHub, serta layanan khusus Super Admin (`system-runtime.service.ts`, `super-admin-db.service.ts`, `super-admin-shell.service.ts`, `traffic.service.ts`).
3. **Antarmuka Pengguna (`src/routes/`, `src/lib/components/`)**:
   - SvelteKit 3 + Svelte 5 Runes + Konsta UI v5 (tema iOS `#0066CC` + aksen harga `#C2410C` WCAG 2.2 AA) + Tailwind CSS v4.
   - SSR penuh dengan *progressive enhancement* (`use:enhance`), responsif mobile-first, dan siap cetak untuk e-ticket & manifest.

## 2. Daftar Migrasi PostgreSQL Aditif (`migrations/`)

Seluruh migrasi dijalankan otomatis saat startup (`RUN_MIGRATIONS_ON_START=true`) dengan `pg_advisory_xact_lock` dan validasi checksum SHA-256:

| Migrasi | Ruang Lingkup |
| --- | --- |
| `001_init.sql` | Skema inti: `users`, `sessions`, `stations`, `routes`, `vehicles`, `vehicle_seats`, `trips`, `trip_fares`, `bookings`, `booking_seats` (partial unique index anti double-booking), `payments`, `cancellations`, `audit_logs`, `app_settings`, `health_probe`. |
| `002_support_tickets.sql` | Tabel `support_tickets` dan `support_messages` untuk Pusat Bantuan & CS. |
| `003_support_live_session.sql` | Kolom `closed_by_role`, `close_reason`, `csat_rating`, `csat_comment`, `rated_at`, dan `message_type` (`text` \| `system`). |
| `004_support_session_automation.sql` | Kolom `resolved_at`, `pending_takeover_*`, perluasan `closed_by_role` (`'system'`), dan partial unique index `uq_support_one_active_per_user`. |
| `005_support_attribution_and_requeue.sql` | Kolom `first_claimed_at`, `last_handled_by_staff_id`, dan `queued_at` dengan indeks `idx_support_tickets_queue_timeout` pada `queued_at`. |
| `006_super_admin_role.sql` | Memperluas constraint peran `users.role` dengan `'super_admin'` beserta indeks pendukung. |

## 3. Mekanisme Anti Double-Booking & Patroni HA

- **Anti Double-Booking**: Partial unique index `idx_booking_seats_active_unique ON booking_seats (trip_id, vehicle_seat_id) WHERE status = 'active'`, penguncian baris terurut (`ORDER BY vehicle_seat_id FOR UPDATE`), `idempotency_key` unik pada `bookings`, serta *sweeper* berkala untuk melepaskan kursi hold kedaluwarsa.
- **Routing RW/RO Patroni HA + PgBouncer**: Seluruh mutasi, login, verifikasi, dan check-in menggunakan `DATABASE_URL` (`nusalaju_db` → Primary). Pencarian jadwal, laporan, dan audit menggunakan `DATABASE_URL_RO` (`nusalaju_db_ro` → Replica) dengan fallback otomatis ke Primary saat failover.
- **Publikasi Online Zero-Inbound (Cloudflare Tunnel)**: Untuk eksposur publik HTTPS tanpa membuka port masuk firewall, `cloudflared` di `pg-app-01` meneruskan trafik terenkripsi (*outbound* port `7844` TCP/UDP) ke `http://127.0.0.1:3000` dengan `CF-Connecting-IP` diprioritaskan pada *rate limiter* (lihat `docs/CLOUDFLARE-TUNNEL.md`).

## 4. Hero Full-Bleed Traveloka, SEO & Performa (`v1.0.10`–`v1.0.18`)

- **Halaman Utama & Pencarian (`/` & `/search`)**: `AppShell.svelte` menerapkan container `<main>` *full-bleed* pada `/` maupun `/search` sehingga berpindah filter tanggal/moda menghasilkan `0px` pergeseran tata letak. `LandingHeroSearch.svelte` menggunakan 4 foto fotografi nyata Indonesia (Wikimedia Commons WebP `768w`/`1600w`, atribusi di `ATTRIBUTION.md`) dengan crossfade latar belakang 6 detik tanpa indikator slideshow, menghormati `prefers-reduced-motion: reduce`, tab moda terhubung ala Traveloka, dan `fetchpriority="high"` hanya pada Slide 1.
- **SEO & Aset**: `static/robots.txt`, `/sitemap.xml` dinamis, `<html lang>` dinamis via `transformPageChunk`, *dynamic import* `jsqr` pada `QrCameraScanner.svelte`, serta header `Cache-Control` 7 hari untuk `/images/` dan `/favicon.*`.

## 5. Live Chat CS Real-Time, Otomatisasi & Atribusi 6-Status (`v1.0.12`–`v1.0.16`)

- **SSE Aman PgBouncer (`support-hub.ts` & `/api/support/[ticketCode]/stream`)**: Push instan `<10ms` in-process + sinkronisasi baca ringan 4 detik + heartbeat 20 detik, **tanpa `LISTEN/NOTIFY`**, guard `syncInFlight`, batas `MAX_LISTENERS_PER_TICKET = 50`, dan auto-stop saat sesi ditutup & dinilai.
- **Siklus Hidup & 6-Status Atribusi (`getSupportAssignmentDisplayState`)**:
  - Maksimal 1 sesi aktif per pelanggan (`409 ACTIVE_SUPPORT_TICKET_EXISTS`).
  - Auto-close 15 menit antrean (di-reset saat `release`) dan 5 menit konfirmasi selesai (`sweeper.service.ts` setiap 30 detik + *lazy expiry*).
  - Serah terima dua arah (`requestTakeover` → `approveTakeover`/`rejectTakeover`/`cancelTakeover`, eskalasi `admin` setelah 120 detik).
  - Klasifikasi 6 status eksklusif: `active_assigned`, `queued_new`, `queued_returned`, `closed_assigned`, `closed_after_release`, dan `closed_never_claimed`.

## 6. Konsol Akar Sistem Super Admin Pro (`/super-admin/*`, `v1.0.17`–`v1.0.18`)

Dipisahkan total (*Separation of Duties*) dari operasional loket/admin dan dilindungi guard ketat `403 Forbidden`:

1. **Ringkasan Sistem (`/super-admin`)**: Kesehatan runtime Node.js, memori proses, *event loop lag*, status database, dan ringkasan keamanan.
2. **Database & SQL Inspector (`/super-admin/database`)**: Statistik ukuran & baris tabel, inspeksi koneksi langsung PostgreSQL 18 (`pg_stat_activity`), *Live Write-Read Probe* teraudit, serta eksekutor SQL baca-saja (`SELECT`/`EXPLAIN`/`SHOW`, transaksi `READ ONLY`, `statement_timeout = '3000ms'`, batas 100 baris, redaksi `password_hash`/`token_hash`, ekspor CSV/JSON).
3. **Trafik HTTP Live (`/super-admin/traffic` & `/api/super-admin/telemetry`)**: Ring buffer O(1) 1.000 sampel, RPS 60 detik, distribusi `2xx/3xx/4xx/5xx`, latensi `p50/p95/p99`, filter error `4xx/5xx`, dan reset counter teraudit.
4. **Zero-RCE Safe Shell (`/super-admin/shell`)**: 14 perintah diagnostik berbasis *allowlist* (`help`, `status`, `memory`, `traffic`, `db stats`, `sessions`, `sse`, `env`, `sweeper run`, `audit tail`, `ratelimit`, `maintenance`, `probe`, `routes`) tanpa pernah mengeksekusi OS shell.
5. **Kontrol Akses & Sesi Global (`/super-admin/access`)**: Pencarian pengguna, tata kelola peran (`LAST_SUPER_ADMIN` guard), reset kata sandi sementara, cabut sesi per pengguna, dan *Emergency Revoke All Other Sessions* (menjaga `locals.sessionId` Super Admin aktif).
6. **Keamanan & Maintenance Mode (`/super-admin/security`)**: Toggle **Maintenance Mode** (`503 Service Unavailable` + `Retry-After: 300` dengan bypass aman untuk Super Admin, `/login`, `/logout`, `/api/health`, aset statis), inspeksi & reset bucket *Rate Limiter* live, dan audit header keamanan HTTP.
7. **Audit Keamanan & Ekspor (`/super-admin/audit` & `/api/super-admin/audit/export`)**: Penelusuran log audit terfilter serta ekspor CSV & JSON aman dari *OWASP CSV Formula Injection* (`_sanitizeCsvCell`).

## 7. Pipeline CI/CD & Rilis Podman OCI

- **`.github/workflows/ci.yml`**: Berjalan pada push/PR ke `main` untuk memverifikasi `license:check`, `i18n:check`, `check`, `test`, `build`, dan `build:tools`.
- **`.github/workflows/build-podman-release.yml`**: Berjalan pada tag `v*` atau `workflow_dispatch` (`gh workflow run`), membangun multi-stage `deploy/podman/Containerfile` (`node:22-alpine`, non-root UID `1000`), mendorong `:vX.Y.Z` + `:latest` ke GHCR, dan menerbitkan 6 aset rilis ke GitHub Releases.

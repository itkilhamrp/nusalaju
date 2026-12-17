# Arsitektur Sistem & Integrasi Patroni HA (`ARCHITECTURE.md`)

## Lapisan Modular

1. **Pure Domain (`src/lib/domain/`)**: Fungsi murni deterministik tanpa I/O (transisi state booking, perhitungan harga IDR integer, refund, ketersediaan kursi, kode booking/tiket, konversi zona waktu IANA, semver, generator layout kursi, sanitasi CSV & redirect).
2. **Server Infrastructure (`src/lib/server/`)**:
   - `config/env.ts`: Validasi tunggal seluruh variabel lingkungan (termasuk auto-load `.env` lokal non-produksi).
   - `db/client.ts` & `db/retry.ts`: Dua pool `postgres.js` (`DATABASE_URL` RW + `DATABASE_URL_RO` RO opsional) dengan `prepare: false` untuk PgBouncer transaction pooling, retry transien failover Patroni (`57P01`, `57P03`, `25006`, `40001`, `40P01`, `ECONNREFUSED`), serta fallback otomatis RO ke RW.
   - `auth/`: Hashing kata sandi `scrypt` OWASP (`N=32768, r=8, p=3`), token sesi SHA-256, dan guard peran.
   - `repositories/`: Interface tunggal `AppRepository` dengan dua implementasi setara kontrak (`memory` dan `postgres`).
   - `services/`: Orkestrasi aturan bisnis, validasi Zod v4, audit log, unggahan bukti bayar (magic bytes), sweeper hold kedaluwarsa, dan pengecekan rilis GitHub.
3. **Antarmuka Pengguna (`src/routes/`, `src/lib/components/`)**:
   - SvelteKit 3 + Svelte 5 Runes + Konsta UI v5 (tema iOS `#007AFF`) + Tailwind CSS v4.
   - SSR penuh dengan progressive enhancement (`use:enhance`), mobile-first, dan print-friendly untuk e-ticket & manifest.

## Mekanisme Anti Double-Booking

- **Di PostgreSQL (`migrations/001_init.sql`)**:
  - Partial unique index `idx_booking_seats_active_unique ON booking_seats (trip_id, vehicle_seat_id) WHERE status = 'active'`.
  - Penguncian baris kursi terurut (`ORDER BY vehicle_seat_id FOR UPDATE`) untuk mencegah deadlock pada pemesanan paralel beririsan.
  - Idempotency key unik (`bookings.idempotency_key`) untuk mencegah duplikasi akibat double-submit.
  - Background sweeper berkala (`sweeper.service.ts`) melepaskan kursi dari hold yang kedaluwarsa (`expires_at < NOW()`).

## Integrasi Patroni HA + PgBouncer + Keepalived VIP

- **Jalur Tulis (RW)**: Seluruh mutasi, transaksi booking, verifikasi bayar, check-in, sesi, dan autentikasi selalu menggunakan `DATABASE_URL` (`app_db` → Primary).
- **Jalur Baca (RO)**: Pencarian jadwal, daftar master data, laporan, dan audit log menggunakan `queryReadWithFallback()` via `DATABASE_URL_RO` (`app_db_ro` → Replica) dengan fallback otomatis ke Primary jika Replica sedang recovery/down.
- **Health Check**: `GET /api/health` dan `/admin/cluster-health` menampilkan `inet_server_addr()` dan `pg_is_in_recovery()` secara langsung serta menyediakan tombol uji tulis-baca `health_probe`.
## Modularitas Frontend & Sistem Customer Service (`v1.0.10`)

- **Halaman Awal Terisolasi (`src/lib/components/landing/`)**: Halaman `/` disusun dari 6 komponen independen (`LandingHeroSearch`, `LandingQuickDateStrip`, `LandingTripResults`, `LandingPopularRoutes`, `LandingModesAndTrust`, `LandingFaqAndDirectory`) dengan foto destinasi kota WebP lokal (`dest-jakarta.webp`, `dest-bandung.webp`, `dest-surabaya.webp`, `dest-lampung.webp`).
- **Pemindai QR Lintas Perangkat (`src/lib/components/staff/QrCameraScanner.svelte`)**: Menggabungkan `BarcodeDetector` bawaan Chromium dengan fallback `jsqr` untuk Firefox/Safari/Desktop Linux, mendukung pergantian webcam bawaan dan kamera USB eksternal via `navigator.mediaDevices.enumerateDevices()`, serta unggah file gambar QR.
- **Layanan Customer Service (`migrations/002_support_tickets.sql`)**: Menambahkan tabel `support_tickets` dan `support_messages` dengan paritas penuh pada `MemoryRepository` dan `PostgresRepository`, proteksi anti-IDOR kepemilikan tiket/pesanan di `support.service.ts`, rate limiting, dan audit log.

## Optimasi Bundling, Lazy Loading & Mobile UI (`v1.0.11`)

- **Dynamic Code Splitting (`QrCameraScanner.svelte`)**: Library dekoder QR `jsqr` dimuat secara *on-demand* (`await import('jsqr')`) saat kamera atau unggah gambar QR dipakai, sehingga bundel awal `/staff/check-in` tetap sangat ringan.
- **Cascade Layer Focus & Anti-Scrollbar Mobile (`src/app.css`)**: Aturan `:focus-visible` berada di dalam `@layer base` agar tidak bertabrakan dengan `@layer utilities` Tailwind v4 (mencegah *double outline*), sementara `overflow-x: clip` dan `.no-scrollbar` menghilangkan scrollbar horizontal kasar di layar ponsel.
- **Preload LCP & Cache Aset Statis**: Gambar hero `/images/hero-transport.webp` dipreload dengan `fetchpriority="high"`, seluruh gambar sekunder memakai `loading="lazy" decoding="async"`, dan `src/hooks.server.ts` menyisipkan `Cache-Control: public, max-age=604800, stale-while-revalidate=86400` untuk `/images/` serta `/favicon.*`.

## Identitas Merek `Nusalaju`, Pusat Bantuan Inline & Real-Time CS Chat SSE (`v1.0.12`)

- **Identitas & Sistem Warna**: Komponen `BrandLogo.svelte` (`light`/`dark`) menyatukan identitas **Nusalaju** di header putih dan footer gelap `#1C2930`. Seluruh angka tarif dan CTA pencarian utama menggunakan token `--color-price: #c2410c` (`5.18:1` WCAG 2.2 AA) berdampingan dengan biru Konsta iOS `#0066CC`.
- **Pusat Bantuan Tanpa Redirect Loop (`src/lib/domain/support-faq.ts`)**: Seluruh FAQ populer dan 6 kategori bantuan di `/support` dirender secara inline via `<details>` dengan filter instan dan tombol pra-isi formulir tiket bantuan, menghilangkan pengalihan berulang ke `/guide#`.
- **Real-Time SSE Aman PgBouncer (`support-hub.ts` & `/api/support/[ticketCode]/stream`)**:
  - Push instan `<10ms` dalam proses yang sama via `publishSupportTicketUpdate()` saat pelanggan atau staf membalas maupun mengubah status tiket.
  - Sinkronisasi lintas replika/worker dilakukan lewat polling baca ringan berkala (4 detik) + heartbeat 20 detik — **tidak memakai `LISTEN/NOTIFY`** agar sepenuhnya kompatibel dengan PgBouncer `pool_mode = transaction` dan Patroni HA.
  - Komponen `SupportChatThread.svelte` digunakan bersama oleh `/support/[ticketCode]` dan `/staff/support/[ticketCode]` dengan deduplikasi pesan berdasarkan `id`, indikator status koneksi langsung, dan pembersihan listener otomatis saat koneksi terputus.

## Validasi Input Real-Time, Kasir Loket POS & Live Chat CS Anti-Tabrakan (`v1.0.13`)

- **Modul Domain Terisolasi**:
  - `src/lib/domain/phone.ts` + `src/lib/components/ui/PhoneInput.svelte`: Sanitasi digit real-time (`0-9`, maks. 15 digit) dengan paritas aturan server `^[0-9]{8,15}$`.
  - `src/lib/domain/cash-register.ts` + `src/lib/components/staff/CashPaymentBox.svelte`: Penghitungan nominal cepat Rupiah, evaluasi status (`empty`, `insufficient`, `exact`, `change`), dan validasi wajib di `/staff/counter`.
- **State Machine Live Chat CS (`migrations/003_support_live_session.sql`)**:
  - Menambahkan kolom `closed_by_role`, `close_reason`, `csat_rating`, `csat_comment`, `rated_at` pada `support_tickets` serta `message_type` (`'text' | 'system'`) pada `support_messages` dengan paritas penuh di `MemoryRepository` dan `PostgresRepository` (`SELECT ... FOR UPDATE`).
  - Penjaga kepemilikan eksklusif (`canStaffReplyToTicket`, `canCustomerReplyToTicket`, `canRateSupportTicket`) memastikan tidak ada dua agen yang membalas bersamaan dan transkrip `closed` bersifat *immutable*.

## Otomatisasi Siklus Hidup CS, Serah Terima Dua Arah & Integritas Arsip (`v1.0.14`)

- **Migrasi Aditif & Indeks Unik Parsial (`migrations/004_support_session_automation.sql`)**:
  - Menambahkan `resolved_at`, `pending_takeover_by_staff_id`, `pending_takeover_requested_at`, `pending_takeover_reason`, memperluas `closed_by_role` dengan `'system'`, serta menerapkan indeks unik parsial `uq_support_one_active_per_user` pada `support_tickets (user_id) WHERE status IN ('open', 'in_progress', 'resolved')`.
- **Mesin Waktu & Eskalasi (`src/lib/domain/support-lifecycle.ts` & `sweeper.service.ts`)**:
  - `expireStaleSupportTicketsService()` dipanggil berkala oleh `sweeper.service.ts` (30 detik) dan secara *lazy* saat memuat/mengirim pesan agar batas waktu 15 menit antrean dan 5 menit konfirmasi selesai tetap konsisten di mode memori maupun PostgreSQL Patroni HA.
  - `canForceTakeover()` membatasi eskalasi supervisor (`admin`) hanya setelah `SUPPORT_TAKEOVER_ESCALATION_SECONDS` (120 detik) sejak `pending_takeover_requested_at`.

## Atribusi Petugas Historis & Reset Timer Requeue (`v1.0.15`)

- **Migrasi Aditif `migrations/005_support_attribution_and_requeue.sql`**: Menambahkan `first_claimed_at`, `last_handled_by_staff_id` (FK `ON DELETE SET NULL`), dan `queued_at` (`NOT NULL DEFAULT now()`) pada `support_tickets`, mem-backfill data eksisting secara idempoten, dan mengganti indeks `idx_support_tickets_queue_timeout` agar mengindeks `queued_at`.
- **Single Source of Truth 6-Status (`getSupportAssignmentDisplayState`)**: Mengklasifikasikan seluruh kombinasi `status`, `assignedStaffId`, dan `lastHandledByStaffId` menjadi 6 status eksklusif (`active_assigned`, `queued_new`, `queued_returned`, `closed_assigned`, `closed_after_release`, `closed_never_claimed`) yang digunakan seragam pada Staff Detail, Staff Inbox, dan Customer Detail.
- **Integritas Transisi & Otorisasi**: `release` mereset `queued_at = now()` tanpa menghapus `last_handled_by_staff_id`, bersifat idempoten jika sudah di antrean; *self-claim*/*self-takeover* ditolak (`403 SUPPORT_SELF_CLAIM_FORBIDDEN`); penutupan tiket oleh staff non-admin mewajibkan kepemilikan aktif (`409 TICKET_NOT_CLAIMED` / `409 TICKET_ASSIGNED_TO_OTHER`).

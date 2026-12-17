# Nusalaju — Transport Reservation (`v1.0.19`)

Aplikasi web reservasi tiket & kursi transportasi point-to-point (**bus**, **shuttle**, **kereta/train**, **kapal/ferry**) dengan denah kursi bernomor, pembayaran transfer bank manual + verifikasi loket, penjualan tunai loket (walk-in), e-ticket QR code, check-in, manifest penumpang, laporan penjualan & okupansi (ekspor CSV), serta integrasi native **PostgreSQL 18 Patroni HA + PgBouncer + Keepalived VIP** di **AlmaLinux 9.9 Minimal** (Podman Quadlet).

- **Lisensi**: GNU AGPL-3.0-or-later (`LICENSE`) dengan header otomatis kompatibel Google `addlicense` (`SPDX-License-Identifier: AGPL-3.0-or-later`).
- **Versi**: `v1.0.19`
- **Stack**: SvelteKit 3 (`@sveltejs/kit@3`), Svelte 5 (Runes), Konsta UI v5 (iOS `#0066CC` WCAG AA), Tailwind CSS v4, TypeScript 6, Node.js `>= 22.17`, PostgreSQL 18 (`postgres.js`), Zod v4, Vitest v5.

## Mulai Cepat (Mode Memori — Tanpa PostgreSQL)

```bash
pnpm install
pnpm dev
```

Buka `http://localhost:5173`. Secara default (`DATA_SOURCE=memory`), aplikasi memuat data contoh stasiun, rute, armada, jadwal keberangkatan, dan akun demo (hanya aktif di mode memori):

| Peran | Email | Kata Sandi |
| --- | --- | --- |
| Super Admin | `superadmin@demo.test` | `demo12345` |
| Admin | `admin@demo.test` | `demo12345` |
| Staff | `staff@demo.test` | `demo12345` |
| Customer | `customer@demo.test` | `demo12345` |

## Daftar Dokumentasi

- [Panduan Deployment (AlmaLinux 9.9 + Patroni HA + Podman)](docs/DEPLOYMENT.md)
- [Panduan Upgrade & Rollback](docs/UPDATING.md)
- [Referensi Konfigurasi Variabel Lingkungan](docs/CONFIGURATION.md)
- [Panduan Pengguna (Penumpang, Petugas Loket, Admin, Super Admin)](docs/USER-GUIDE.md)
- [Panduan Pengembangan & Pengujian](docs/DEVELOPMENT.md)
- [Arsitektur Sistem & Failover Patroni HA](docs/ARCHITECTURE.md)
- [Konvensi Kode, Error Code & Lisensi](docs/CONVENTIONS.md)
- [Pemecahan Masalah (Troubleshooting)](docs/TROUBLESHOOTING.md)
- [Checklist Produksi](docs/CHECKLIST.md)
- [Kebijakan Keamanan](SECURITY.md)
- [Atribusi Fotografi Asli](ATTRIBUTION.md)

## Skrip Utama (`package.json`)

```bash
pnpm run check            # svelte-kit sync && svelte-check
pnpm run test             # Unit test + Memory contract test (Vitest)
pnpm run test:integration # Integration & Postgres contract test (butuh PostgreSQL)
pnpm run i18n:check       # Validasi keselarasan kunci id.json & en.json
pnpm run license:add      # Tambah header SPDX AGPL-3.0-or-later (addlicense)
pnpm run license:check    # Verifikasi header lisensi seluruh source file
pnpm run build            # Build produksi SvelteKit (adapter-node)
pnpm run build:tools      # Bundle CLI migrasi & create-admin ke tools/
```

## Rilis Podman & GitHub CLI (`gh`)

Workflow `.github/workflows/build-podman-release.yml` dapat dipicu otomatis lewat tag `v*` maupun manual dari terminal menggunakan GitHub CLI (`gh`):

```bash
# Memicu Build Podman Release (otomatis memakai versi package.json atau tentukan tag SemVer)
gh workflow run build-podman-release.yml --ref main -f version=v1.0.19

# Memantau progres build secara langsung hingga selesai
RUN_ID=$(gh run list --workflow=build-podman-release.yml --limit 1 --json databaseId --jq '.[0].databaseId')
gh run watch "$RUN_ID" --exit-status

# Mengunduh 6 aset GitHub Release (arsip .oci.tar.gz, .sha256, Quadlet, template .env, skrip upgrade)
gh release download v1.0.19 -D ./release-v1.0.19
```

Panduan lengkap build lokal Podman, Quadlet AlmaLinux 9.9, dan *auto-rollback* tersedia di [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) dan [docs/UPDATING.md](docs/UPDATING.md).

## Catatan Rilis

### Catatan Rilis `v1.0.19`
- **Sinkronisasi Menyeluruh 15 Berkas Markdown (`.md`)**: Memperbarui seluruh dokumentasi proyek (`README.md`, `SECURITY.md`, `ATTRIBUTION.md`, `AGENTS.md`, `CLAUDE.md`, `.github/copilot-instructions.md`, dan 9 dokumen di `docs/`) agar 100% akurat terhadap sistem aktual (peran `super_admin` 7 rute, 6 migrasi PostgreSQL `001`–`006`, Hero Traveloka full-bleed `/` & `/search`, Live Chat CS 6-status, dan seluruh 34 *Error Code*).
- **Panduan Lengkap Build Podman Release & GitHub CLI (`gh`)**: Menambahkan dokumentasi praktis pemicuan, pemantauan live, debugging log, pengunduhan 6 aset rilis lewat `gh` (`gh workflow run`, `gh run watch`, `gh run view --log-failed`, `gh release download`), serta build/ekspor arsip OCI lokal dengan Podman di `docs/DEPLOYMENT.md` dan `docs/UPDATING.md`.
- **Perbaikan Drift Operasional & Bootstrap `super_admin` (`scripts/create-admin.ts`)**: Menambahkan dukungan `--role admin|super_admin` dan pemilihan peran interaktif pada `scripts/create-admin.ts` (tetap melarang `--password` di argumen CLI), memperbaiki nama skrip aktual (`db:migrate`, `admin:create`) di `docs/DEVELOPMENT.md`, serta menyelaraskan `ARG APP_VERSION=v1.0.19`, `BODY_SIZE_LIMIT=6M`, dan path `/app/data/payment-proofs` di `deploy/podman/Containerfile`, `docs/CONFIGURATION.md`, dan `docs/CHECKLIST.md`.

### Catatan Rilis `v1.0.18`
- **Perbaikan Bug Layout `/search` Full-Bleed (0px Layout Shift)**: Menyeragamkan `AppShell.svelte` agar rute `/` dan `/search` sama-sama menggunakan container full-bleed sehingga memilih opsi selain *Semua Jadwal* (*Hari Ini*, *Besok*, tab moda, atau *Cari Jadwal*) tidak lagi memecah hero menjadi kotak atau memicu *double padding*.
- **Hero Traveloka 1:1 Tanpa Indikator Slideshow**: Menghapus seluruh indikator slideshow (titik slide, tombol pause/play, dan pill lokasi dekoratif), mempertahankan crossfade latar belakang 6 detik yang halus (hormat `prefers-reduced-motion`), serta meningkatkan pemilih moda menjadi *connected tab strip* ala Traveloka.
- **Upgrade Super Admin Pro (`/super-admin/*`, 100% Data Nyata)**:
  - **Keamanan, Firewall & Maintenance Mode (`/super-admin/security`)**: Toggle **Maintenance Mode** (`503 Service Unavailable` + `Retry-After: 300`, bypass aman untuk Super Admin, `/login`, `/api/health`), inspeksi & reset **Rate Limiter** live (per bucket / massal), serta audit header keamanan HTTP aktif.
  - **Database Pro (`/super-admin/database`)**: Live `pg_stat_activity` (PostgreSQL 18), tombol **Uji Tulis-Baca Live (Live Probe)**, serta ekspor hasil SQL Read-Only ke **CSV / JSON**.
  - **Akses & Sesi Global Pro (`/super-admin/access`)**: Pencarian akun, **Reset Kata Sandi Sementara** langsung, **Cabut Semua Sesi per Akun**, dan **Emergency Revoke Semua Sesi Lain** (menjaga sesi aktif Super Admin).
  - **Ekspor Audit CSV/JSON (`/api/super-admin/audit/export`)**: Unduh bukti audit dengan mitigasi *OWASP CSV Formula Injection*.
  - **Trafik & Safe Shell Pro**: Filter error `4xx/5xx` & reset counter telemetri di `/super-admin/traffic`, ditambah 4 perintah SRE baru (`ratelimit`, `maintenance`, `probe`, `routes`) tetap Zero-RCE.

### Catatan Rilis `v1.0.17`
- **Peran Baru `super_admin` (Pemisahan Tugas / Separation of Duties)**: Konsol khusus akar sistem (`/super-admin`) yang terpisah penuh dari operasional loket/check-in staf dan admin operasional, dengan akun demo lokal `superadmin@demo.test` / `demo12345` serta migrasi PostgreSQL `migrations/006_super_admin_role.sql`.
- **Database & Inspektor SQL Baca-Saja (`/super-admin/database`)**: Statistik baris & ukuran seluruh tabel secara langsung ditambah eksekutor kueri `SELECT`/`EXPLAIN`/`SHOW` yang memblokir DDL/DML/komentar/multi-pernyataan, memaksa transaksi `READ ONLY` + `SET LOCAL statement_timeout = '3000ms'` pada PostgreSQL, membatasi 100 baris, dan otomatis menyensor `password_hash`/`token_hash`.
- **Trafik HTTP & Telemetri Live (`/super-admin/traffic` & `/api/super-admin/telemetry`)**: Ring buffer 1.000 sampel berbiaya O(1), `monitorEventLoopDelay`, RPS 60 detik, distribusi status `2xx/3xx/4xx/5xx`, latensi `p50/p95/p99`, 10 rute tersibuk (dinormalisasi tanpa PII), dan pembaruan otomatis 5 detik.
- **Safe Diagnostic Shell (`/super-admin/shell`)**: Konsol SRE berbasis allowlist (`help`, `status`, `memory`, `traffic`, `db stats`, `sessions`, `sse`, `env` dengan redaksi rahasia, `sweeper run`, `audit tail [n]`) tanpa eksekusi OS shell (Zero-RCE) dan dicatat penuh ke audit log.
- **Tata Kelola Peran, Pencabutan Sesi Global & Anti-Privilege-Escalation (`/super-admin/access` & `/super-admin/audit`)**: Admin operasional diblokir (`403`) saat mencoba membuat/mengubah/mereset akun `super_admin`; penjaga `LAST_SUPER_ADMIN` (`409`) mencegah kehilangan Super Admin aktif terakhir; pencabutan sesi global dan penelusuran audit keamanan sistem.

### Catatan Rilis `v1.0.16`
- **Hero Full-Bleed 1:1 Traveloka & Slideshow Foto Asli Internet (Non-AI)**: Mengubah hero halaman utama menjadi kanvas *full-bleed* proporsional dengan 4 foto fotografi nyata Indonesia dari Wikimedia Commons (Pelabuhan Bakauheni, KAI Argo Merbabu Semarang Tawang, Matahari Terbit Gunung Bromo, dan Koridor Tol Serpong–Balaraja) dalam animasi crossfade otomatis yang menghormati `prefers-reduced-motion`, dilengkapi kontrol Pause/Play, indikator slide, keterangan lokasi, dan atribusi lengkap di `ATTRIBUTION.md`.
- **Optimasi Lighthouse Desktop & Mobile**: WebP lokal responsif (`768w` & `1600w`), preload `imagesrcset` + `fetchpriority="high"` khusus Slide 1 (Slide 2–4 `loading="lazy" fetchpriority="low"`), `static/robots.txt`, endpoint dinamis `/sitemap.xml`, `<html lang>` dinamis per locale via `transformPageChunk`, serta metadata SEO & OpenGraph.
- **Hardening Audit `@swarm` Live Chat CS**: Guard kepemilikan petugas pada `reopenSupportTicketService`, reset `queuedAt` saat pelanggan membalas teks langsung pada tiket `resolved` tanpa petugas, guard `TICKET_CLOSED` pada `cancelTakeoverService`, penyelarasan sweeper `30_000 ms`, guard `syncInFlight` + auto-stop polling SSE saat tiket ditutup & dinilai, serta batas `MAX_LISTENERS_PER_TICKET = 50` di `support-hub.ts`.

### Catatan Rilis `v1.0.15`

- **Atribusi Petugas Historis 6-Status (`migrations/005_support_attribution_and_requeue.sql`)**: Menambahkan kolom aditif `first_claimed_at`, `last_handled_by_staff_id`, dan `queued_at` serta fungsi murni `getSupportAssignmentDisplayState()` di `src/lib/domain/support-lifecycle.ts`. Sesi yang diklaim petugas lalu dikembalikan ke antrean (`release`) dan kemudian ditutup pelanggan kini tampil akurat sebagai **"Dikembalikan ke Antrean Sebelum Ditutup"** dengan keterangan **"Terakhir ditangani oleh {agent}"** — tidak lagi salah tampil sebagai *"Tidak Ada Petugas (Ditutup sebelum diambil)"*.
- **Reset Timer Antrean 15 Menit Saat *Requeue***: `getQueueDeadline()`, `isQueueExpired()`, dan sweeper kini menghitung batas 15 menit dari `queued_at` (di-reset ke `NOW()` setiap `release`), mencegah bug *instant auto-close* pada tiket yang sudah ditangani > 15 menit sebelum dikembalikan ke antrean.
- **Kelayakan CSAT Pasca-*Release* & Penjaga *State Machine***: Pelanggan tetap berhak menilai CSAT jika pernah dilayani petugas sebelum sesi dikembalikan ke antrean; `release` bersifat idempoten; staff non-admin wajib mengklaim sesi sebelum menutup (`409 TICKET_NOT_CLAIMED`); *self-claim* / *self-takeover* oleh staff pada tiket buatannya sendiri ditolak (`403 SUPPORT_SELF_CLAIM_FORBIDDEN`).
- **Sinkronisasi Real-Time SSE & Konsistensi UI**: `ticketFingerprint` SSE menyertakan `lastHandledByStaffId`, `queuedAt`, dan `csatRating`; auto-sync `invalidateAll()` *single-shot* saat hitung mundur `00:00`; tombol tiket tertutup di `/staff/support` menjadi **"Lihat Arsip"**.

### Catatan Rilis `v1.0.14`
- **Pembatasan 1 Sesi Live Chat CS Aktif per Pelanggan (`migrations/004_support_session_automation.sql`)**: Pelanggan yang masih memiliki sesi `open`, `in_progress`, atau `resolved` tidak dapat membuat tiket baru (`409 ACTIVE_SUPPORT_TICKET_EXISTS` + *partial unique index* PostgreSQL `uq_support_one_active_per_user`), dan halaman `/support` otomatis menampilkan kartu **Lanjutkan Percakapan Aktif**.
- **Otomatisasi Penutupan Sesi 15 Menit Antrean & 5 Menit Konfirmasi Selesai**: *Sweeper* latar belakang (interval 30 detik) dan pemeriksaan *lazy* di `support.service.ts` otomatis menutup tiket `open` tanpa petugas setelah **15 menit** dan tiket `resolved` tanpa konfirmasi pelanggan setelah **5 menit** (`closedByRole: 'system'`), lengkap dengan pesan sistem di linimasa, pembaruan SSE langsung, serta hitung mundur `MM:SS` di UI.
- **Konfirmasi Ambil Alih Sesi Dua Arah Antar Petugas CS**: Mengganti pengambilalihan sepihak dengan alur **Ajukan Ambil Alih Sesi** (`requestTakeover`) → petugas pemilik sesi dapat **Setujui Pengalihan** (`approveTakeover`) atau **Tolak Permintaan** (`rejectTakeover`), pemohon dapat **Batalkan Permintaan** (`cancelTakeover`), dan *Admin* memiliki eskalasi **Ambil Alih Paksa (Supervisor)** jika permintaan tertunda melewati 120 detik.
- **Perbaikan Status Kontradiktif Tiket Ditutup & Penjaga Parameter i18n**: Tiket `closed` yang belum pernah diambil petugas kini menampilkan **Tidak Ada Petugas (Ditutup sebelum diambil)** (bukan *Belum Diambil (Antrean)*), dikecualikan dari filter `assignee=unassigned`, menonaktifkan survei CSAT 1–5 jika belum ada agen yang melayani, menghentikan SSE menjadi mode **Arsip Transkrip**, memperbaiki interpolasi `{agent}` pada modal ambil alih, serta menambahkan pengecekan parameter i18n otomatis di `scripts/i18n-check.ts`.

### Catatan Rilis `v1.0.13`
- **Validasi Real-Time Nomor HP Khusus Angka (`PhoneInput.svelte` & `src/lib/domain/phone.ts`)**: Memblokir seluruh karakter non-angka sejak awal saat pengetikan (`keydown`/`input`) maupun tempel (`paste`) di seluruh 5 halaman formulir nomor HP (`/staff/counter`, `/trips/[tripId]/book`, `/register`, `/account`, `/admin/users`), lengkap dengan validasi ketat `^[0-9]{8,15}$` pada sisi server.
- **Perombakan Kasir Tunai Loket Bebas Ambigu (`CashPaymentBox.svelte` & `src/lib/domain/cash-register.ts`)**: Menghapus label ambigu *"Opsional — Hitung Kembalian"* di `/staff/counter`, mewarnai total tagihan dengan aksen harga `#C2410C`, menambahkan tombol nominal cepat (**Uang Pas** + pecahan Rupiah realistis), pemformatan ribuan otomatis (`Rp 200.000`), penguncian tombol submit saat uang belum diisi atau kurang, serta validasi server `cashTenderedIdr >= totalIdr`.
- **Perombakan Total Live Chat CS Setara Traveloka (`migrations/003_support_live_session.sql`)**:
  - **Anti-Tabrakan Agen Eksklusif**: Tiket baru (`open`) masuk antrean tanpa pemilik; petugas wajib mengklik **Ambil Sesi Ini** (`claim`) sebelum membalas (`409 TICKET_NOT_CLAIMED`). Saat ditangani (`in_progress`), hanya agen pemilik sesi yang dapat membalas; staf/admin lain melihat **Mode Pantau (Read-Only)** dengan opsi **Ambil Alih Sesi** (`takeover`) berkonfirmasi `ConfirmDialog`.
  - **Timeline Event Sistem Real-Time & Penutupan Sesi**: Setiap aksi *claim*, *takeover*, *release*, *resolve*, *reopen*, dan *close* tercatat sebagai pil event sistem di tengah ruang obrolan dan langsung dikirim ke pelanggan & staf lewat SSE.
  - **Konfirmasi Penyelesaian, Transkrip Read-Only & Rating CSAT 1–5 Bintang**: Saat agen menandai selesai (`resolved`), pelanggan mendapat kartu konfirmasi (*Ya, Selesai & Tutup* / *Belum, Lanjutkan*). Sesi `closed` terkunci permanen sebagai transkrip read-only (`409 TICKET_CLOSED`) lengkap dengan survei kepuasan **CSAT 1–5 Bintang** serta tombol **Mulai Percakapan Baru**.
  - **Filter Antrean Inbox CS (`/staff/support`)**: Menambahkan tab filter kepemilikan (**Semua**, **Antrean Belum Diambil**, **Sesi Saya**, **Agen Lain**), lencana agen penanggung jawab, dan lencana bintang CSAT.

### Catatan Rilis `v1.0.12`
- **Identitas Merek Unik (`Nusalaju`)**: Menghadirkan merek asli **Nusalaju** lengkap dengan logo vektor modular (`BrandLogo.svelte` mode terang/gelap), `favicon.svg` baru, nama aplikasi di `id.json`/`en.json`, dan operator demo `Nusalaju Express` tanpa mengubah struktur paket atau nama layanan Podman Quadlet.
- **Landing Page 1:1 Traveloka, Warna Harga Oranye WCAG AA (`#C2410C`) & Footer 4 Kolom (`#1C2930`)**: Memperkenalkan token warna harga oranye `--color-price: #c2410c` (kontras `5.18:1` WCAG 2.2 AA pada putih) untuk tombol cari utama, seluruh angka tarif di hasil pencarian/rute populer/detail jadwal/checkout, tombol `Masuk` pil biru pucat khas Traveloka di header, serta footer 4 kolom gelap `#1C2930` yang bersih tanpa tautan duplikat.
- **Overhaul Pusat Bantuan `/support` (Tanpa Duplikasi & Tanpa Loop `/guide#`)**: Mengadopsi tata letak 2 kolom ala Traveloka Help Center dengan pencarian instan, daftar **Topik Populer** berbasis akordeon `<details>` berjawaban langsung (`src/lib/domain/support-faq.ts`) + tombol 1-klik **Buat Tiket untuk Topik Ini**, serta grid 6 kategori bantuan di sisi kanan.
- **Percakapan Layanan Pelanggan Real-Time (SSE + Event Hub Aman PgBouncer)**: Menambahkan `src/lib/server/realtime/support-hub.ts`, endpoint terautentikasi anti-IDOR `GET /api/support/[ticketCode]/stream` (`text/event-stream`, push `<10ms` in-process + sinkronisasi baca 4 detik + heartbeat 20 detik tanpa `LISTEN/NOTIFY` agar 100% aman di PgBouncer `pool_mode = transaction`), serta komponen bersama `SupportChatThread.svelte` untuk halaman pelanggan (`/support/[ticketCode]`) dan petugas (`/staff/support/[ticketCode]`) sehingga pesan baru dan perubahan status langsung tampil tanpa refresh browser.

### Catatan Rilis `v1.0.11`
- **Perbaikan Double Focus Outline Global (`@layer base` + Konsta UI iOS Theme)**: Memindahkan aturan `:focus-visible` di `src/app.css` ke dalam `@layer base` Tailwind CSS v4, memisahkan fokus tombol/tautan dengan fokus single-ring Konsta UI iOS untuk kolom input/select/textarea (`box-shadow` halus tanpa garis ganda), serta menghapus `focus:ring-2` duplikat di `PasswordInput`, `/login`, `/register`, dan `/account`.
- **Redesign Pemilih Bahasa 1:1 Traveloka & tiket.com (`LanguageSwitcher.svelte`)**: Mengganti tombol pil sederhana `ID | EN` menjadi menu dropdown berikon bendera SVG inline (`IDR | ID` / `IDR | EN` + chevron) lengkap dengan popover aksesibel (`Bahasa Indonesia`, `English`, centang biru `#0066CC`, informasi mata uang `IDR`, tutup via `ESC` & klik luar).
- **Polish UI/UX Mobile & Penghapusan Scrollbar Horizontal Jelek**: Menambahkan `overflow-x: clip` pada `html, body`, kelas utilitas `.no-scrollbar` pada strip tanggal cepat (`LandingQuickDateStrip`), tab moda geser satu baris (`LandingHeroSearch`), serta navigasi horizontal `StaffShell`, `AdminShell`, dan `AccountShell`, ditambah perapian header mobile `AppShell` (`h-14 md:h-16`, truncation aman).
- **Optimasi Performa, Tree-Shaking, Lazy Loading & Cache**: Mengubah impor statis `jsqr` (`~151 KB`) di `QrCameraScanner.svelte` menjadi dynamic import `await import('jsqr')` sesuai kebutuhan, menambahkan `<link rel="preload" as="image" href="/images/hero-transport.webp">` + `fetchpriority="high" decoding="async"` untuk LCP hero, `loading="lazy" decoding="async"` pada gambar bukti transfer & kartu bawah lipatan, serta header `Cache-Control` 7 hari (`stale-while-revalidate`) untuk aset `/images/` dan `/favicon.*`.

### Catatan Rilis `v1.0.10`
- **1-Klik Auto-Copy Kode Booking & Kode Tiket + Check-In Desktop Petugas**: Menambahkan komponen reusable `CopyCodeButton.svelte` (Clipboard API + fallback non-HTTPS untuk LAN lokal, `aria-live="polite"`, aman cetak) pada seluruh halaman pesanan pelanggan, e-ticket, verifikasi transfer, daftar pesanan petugas, detail pesanan petugas, dan manifest perjalanan. Halaman `/staff/check-in` kini mendukung tombol **Tempel dari Clipboard**, normalisasi huruf besar otomatis, pencarian baca-saja via `?code=` (tanpa mutasi tak disengaja), serta tata letak 2 kolom desktop dengan daftar **Keberangkatan Hari Ini**.
- **Penghapusan Total Menu & Elemen Duplikat**: Merapikan navigasi lintas peran di `AppShell`, `AdminShell`, `StaffShell`, `AccountShell`, dan Hero Banner agar setiap ruang kerja hanya menampilkan menu relevan tanpa tautan ganda. Mengganti 4 kartu pintasan duplikat di `/staff` dengan **4 Kartu KPI Operasional Langsung** serta mengganti 10 kartu direktori modul duplikat di `/admin` dengan panel **Keberangkatan Hari Ini & Okupansi** + **Aktivitas Audit Terbaru**.
- **Major Upgrade Halaman Awal (`/`) Setara Traveloka & tiket.com**: Memperbarui kartu pencarian mengambang dengan tab moda berikon (`Bus`, `Shuttle`, `Kereta`, `Kapal Feri`), memperluas **Rute Populer & Tarif Terbaik** hingga 8 rute aktif dengan filter tab moda interaktif, durasi estimasi, dan jumlah jadwal; menambahkan **Pilihan Moda Transportasi** 4 kolom, blok **Keunggulan Layanan & Metode Pembayaran Resmi** (100% sesuai aturan operator aktif tanpa logo/promo palsu), **Pertanyaan Umum (FAQ)** akordeon native `<details>`, serta **Direktori Rute & Terminal Aktif** 2 tab.

### Catatan Rilis `v1.0.8`
- **Perbaikan Bloker Denah Kursi Armada (`/admin/vehicles`) — Tidak Lagi Menutup Saat Klik Kursi**: Memperbaiki bug SvelteKit form action (`action="?/toggleSeat"`) yang sebelumnya menghapus parameter `?inspect=<vehicleId>` sehingga panel **Kelola Denah Kursi** selalu tertutup setiap kali admin mengaktifkan/menonaktifkan kursi. Seluruh aksi kini mempertahankan `?inspect=<vehicleId>` + `update({ reset: false })`, sehingga panel tetap terbuka secara *in-place* tanpa harus bolak-balik.
- **Tata Letak Master–Detail 2 Kolom & Mode Batch Pilih Banyak (`/admin/vehicles`)**: Merombak halaman Master Armada menjadi workspace 2 kolom (daftar armada + pencarian & filter moda di kiri, editor denah kursi lengket di kanan), melengkapi **Mode 1-Klik** (klik kursi langsung + tombol **Toggle 1 Baris Penuh** `B1..Bn`), **Mode Pilih Banyak** (dukungan `Shift+Click` rentang kursi, `ESC` batal pilihan, penghitung kursi terpilih, serta aksi server `?/bulkToggleSeats` dalam 1 log audit `vehicle_seat.bulk_toggled`), visual kursi nonaktif ramah buta warna (garis putus-putus + tanda `×`), dan formulir `+ Tambah Armada` lipat.
- **Standarisasi UX & Anti-Reset di Seluruh Panel Administrasi (`/admin/**`)**: Mempertahankan nomor halaman `?page=N` setelah aksi pada `/admin/trips` dan `/admin/users`; menjaga panel edit/reset tetap terbuka saat terjadi kesalahan validasi (`result.type === 'success'`); mencegah reset isian formulir saat pratinjau `/admin/trips/generate` dan simpan `/admin/settings`; menambahkan formulir tambah lipat & filter status cepat pada `/admin/stations`, `/admin/routes`, `/admin/trips`, dan `/admin/users`; menambahkan `data-sveltekit-noscroll` pada preset `/admin/reports` dan chip `/admin/audit-logs`; serta menghadirkan notifikasi mengambang WCAG 2.2 AA (`AdminToast.svelte`).

### Catatan Rilis `v1.0.7`
- **Sinkronisasi Penuh Alur Lintas Peran (Customer ↔ Staff ↔ Admin)**: Menghapus seluruh jalan buntu `403` dan respons JSON mentah pada navigasi browser; `src/hooks.server.ts` kini merender halaman kesalahan HTML yang ramah lengkap dengan tombol kembali sesuai peran (`+error.svelte`), halaman `/trips/[tripId]` menampilkan tombol **Jual via Loket Tunai** otomatis bagi petugas/admin, `/trips/[tripId]/book` mengarahkan petugas/admin ke `/staff/counter?tripId=...`, `AccountShell` menambahkan pintasan `/staff` bagi admin, dan `/admin/trips` menyediakan tautan cepat `Loket` di samping `Manifest`.
- **Hardening Keamanan Modern (OWASP)**: Menambahkan *sliding-window rate limiter* ringan bebas dependensi (`src/lib/server/security/rate-limit.ts`) untuk melindungi `/login` (10/15 menit), `/register` (5/15 menit), `/account/password` (8/15 menit), dan `/staff/check-in` (60/menit); menambahkan header keamanan modern (`Content-Security-Policy`, `Permissions-Policy`, `Cross-Origin-Opener-Policy`, dan `Strict-Transport-Security` saat HTTPS); menyembunyikan IP node internal Patroni pada `GET /api/health` publik (hanya tampil bagi admin); menetapkan `Cache-Control: private, no-store` pada bukti pembayaran; serta validasi ketat `YYYY-MM-DD` pada header `Content-Disposition` ekspor CSV.
- **Peningkatan UI/UX 1:1 Setara Traveloka & tiket.com (Desktop & Mobile)**: Kartu pencarian mengambang kini memakai tab moda di bagian atas (*top-tabbed search widget*), tampilan hasil pencarian desktop menggunakan tata letak 2 kolom (**Sidebar Filter & Urutkan lengket** di kiri + daftar jadwal di kanan) sementara mobile memakai panel filter lipat yang hemat ruang, ditambah header 1 baris yang bersih dan footer 3 kolom terstruktur.
- **Deployment & Update Otomatis Versi Terbaru (`:latest` & `--resolve-latest`)**: File Quadlet (`deploy/podman/transport-reservation.container`) dan aset rilis GitHub Actions kini default ke tag `:latest` + `AutoUpdate=registry` sehingga operator tidak lagi wajib mengetik nomor versi secara manual saat deploy atau upgrade. Skrip `update-from-release.sh` kini mendukung 5 mode: tanpa argumen (auto-deteksi repo + `:latest`), `owner/repo` (`:latest`), `--resolve-latest owner/repo` (kunci ke tag rilis terbaru via GitHub API), versi terkunci (`v1.0.7`), dan `--offline`.

### Catatan Rilis `v1.0.6`
- **Shell Navigasi Terpadu Admin & Staff (`AdminShell` & `StaffShell`)**: Menambahkan tata letak 2 kolom profesional (sidebar kiri lengket pada desktop + bilah pil horizontal pada mobile, serta mode `no-print` untuk cetak manifest bersih) pada seluruh **11 halaman Panel Administrasi (`/admin/**`)** dan **8 halaman Operasional Petugas (`/staff/**`)**, selaras dengan standar antarmuka Extranet tiket.com & Traveloka TERA.
- **Perbaikan Bloker Master Armada & Denah Kursi (`/admin/vehicles`)**: Memperbaiki bug kritis `VALIDATION_FAILED` pada pembuatan armada (`defaultSeatClass` kini mengirim `classRanges` valid), menambahkan 5 preset konfigurasi armada sekali klik (Bus 2-2 Eksekutif/Campuran, Bus 2-3, Shuttle HiAce, Kereta 2-2, Kapal Feri 3-3), pratinjau denah kabin *real-time* sebelum simpan, serta inspektor kursi visual sesuai grid baris/kolom/lorong asli.
- **Perbaikan Bug Jumlah Kursi Tersedia & Overhaul Penuh 11 Menu Admin**: Memperkenalkan helper domain `getAvailableSeatCount(trip)` untuk memperbaiki tampilan sisa kursi pada `/admin/trips`, `/staff`, dan `/staff/counter`; menambahkan **Action Center** pada `/admin`, edit inline stasiun pada `/admin/stations`, tukar asal-tujuan + opsi buat rute balik (PP) pada `/admin/routes`, dialog konfirmasi `ConfirmDialog` untuk pembatalan jadwal, pratinjau konflik detail pada `/admin/trips/generate`, `PasswordInput` + validasi server `confirmPassword` (`PASSWORD_MISMATCH`) + editor peran + proteksi *self-lockout* pada `/admin/users`, pratinjau langsung kartu rekening pelanggan pada `/admin/settings`, 4 preset tanggal + bar okupansi visual pada `/admin/reports`, filter cepat kategori pada `/admin/audit-logs`, serta tampilan kesehatan klaster bilingual pada `/admin/cluster-health`.
- **Overhaul Penuh 8 Menu Operasional Petugas (`/staff/**`)**: Menambahkan kalkulator kembalian kasir tunai opsional di `/staff/counter`, filter cepat + nomor antrean FIFO di `/staff/verifications`, daftar penumpang/kursi + tautan buka gambar penuh + chip alasan tolak 1-klik di `/staff/verifications/[paymentId]`, tabel penumpang lengkap + riwayat pembatalan/refund + `ConfirmDialog` di `/staff/bookings/[bookingCode]`, serta progress bar *boarding*, filter status, dan tombol **Check-In 1-Klik** langsung pada `/staff/trips/[tripId]/manifest`.

### Catatan Rilis `v1.0.5`
- **Sistem Akun & Keamanan Kata Sandi Terpadu**: Menambahkan `AccountShell` (sidebar 2 kolom desktop & tab horizontal mobile untuk Profil, Pesanan Saya, Keamanan & Kata Sandi, serta Keluar), komponen `PasswordInput` dengan tombol Tampilkan/Sembunyikan yang aksesibel WCAG AA, kolom **Konfirmasi Kata Sandi** (`confirmPassword`) di `/account/password` dan `/register` beserta validasi client/server (`PASSWORD_MISMATCH`, `PASSWORD_SAME_AS_CURRENT`), banner konfirmasi di `/login?passwordChanged=1`, serta header `AppShell` dengan tombol `Masuk` + `Daftar` (tamu), chip avatar inisial (pengguna masuk), dan `<footer>` profesional.
- **Transparansi Batas Penumpang & Perbaikan Filter Cari Jadwal**: Menjelaskan batas kursi per pesanan (`Maks. 6 kursi`) secara eksplisit lengkap dengan petunjuk pemesanan rombongan, memperbaiki jebakan filter tanggal tersembunyi sehingga mode `Semua Tanggal` berfungsi akurat secara default, memperluas strip tanggal cepat menjadi 8 slot (`Semua Tanggal` + 7 hari), menyinkronkan bilah filter dengan chip filter aktif yang dapat dihapus 1 klik, menampilkan sisa kursi sesuai kelas aktif, serta estimasi total harga otomatis untuk `> 1` penumpang.
- **Peningkatan Visual Setara Traveloka & tiket.com**: Menambahkan 5 aset fotografi WebP lokal teroptimasi (`265.6 KB` total) untuk Hero Banner ber-overlay WCAG AA dengan kartu pencarian mengambang, 4 kartu **Rute Populer** dinamis dari jadwal aktif, dan 4 kartu **Periksa Ini Sebelum Berangkat** yang terhubung langsung ke jangkar halaman panduan.
- **Pembaruan Panduan `/guide`**: Menambahkan navigasi cepat (`#rules`, `#steps`, `#seat-legend`, `#status`, `#counter`, `#faq`), penjelasan aturan batas penumpang/rombongan, bagian keamanan akun, dan 7 FAQ lengkap.

### Catatan Rilis `v1.0.4`
- **Konektor Perjalanan & Label Tanpa Transit (`JourneyTimeline`)**: Mengganti panah tipis dan teks `"Langsung"` yang ambigu dengan komponen `JourneyTimeline` responsif (label eksplisit `Berangkat`, `Tiba (Est.)`, kapsul durasi, konektor 2px tegas, `Tanpa Transit` / `Non-stop`, serta *vertical timeline* otomatis di layar mobile).
- **Tata Letak Desktop & Mobile Profesional**: Container desktop diperluas ke `max-w-6xl`, strip tanggal cepat 7 hari penuh merata (`grid-cols-7`), bar Urutkan & Filter kini menampilkan label terlihat beserta tombol `Atur Ulang Filter` menyeluruh, strip ringkas 3 langkah pemesanan, dan kartu jadwal dilengkapi label `Titik Naik`/`Titik Turun` serta harga `/kursi`.
- **Halaman Panduan `/guide` Dinamis**: Membaca aturan operator aktif langsung dari database/pengaturan (maksimal kursi, batas waktu bayar, batas pembatalan, persentase refund), legenda 5 warna kursi, panduan loket tunai & check-in 8 karakter, 6 FAQ lengkap, serta info akun demo khusus mode memori lokal.
- **Perbaikan Total GitHub Actions Workflows**: Menambahkan `.github/workflows/ci.yml` cepat dengan `pnpm` store cache dan urutan langkah valid (`pnpm install` sebelum `license:check`), serta memperbarui `.github/workflows/build-podman-release.yml` agar mendeteksi versi otomatis dari tag Git / `package.json` tanpa *hardcode* `v1.0.0` dan mem-patch Quadlet menggunakan regex dinamis.

### Catatan Rilis `v1.0.3`
- **Standar Ketat WCAG 2.2 AA & Konsta UI v5 iOS**: Meningkatkan seluruh rasio kontras warna agar lolos WCAG 2.2 AA (`>= 4.5:1`) menggunakan Apple HIG Accessible iOS Blue `#0066CC` (`5.57:1`), teks sekunder `#52525B` (`6.93:1`), tombol `emerald-700` (`5.48:1`), penghapusan total `text-slate-400`, penambahan *Skip to main content*, `:focus-visible` + `scroll-margin-top`, `aria-current="page"`, safe-area bottom `Tabbar`, serta penyeragaman seluruh tombol `<Button>` Konsta UI (`!h-auto min-h-[44px] py-2.5 gap-2`).
- **Pengalaman Pencarian Setara Traveloka / Tiket.com / KAI Access**: Penambahan pemilih jumlah penumpang (`1–4`), **Quick Date Strip 7 hari** sekali ketuk, **Urutkan** (`Berangkat Paling Awal`, `Harga Termurah`, `Durasi Tercepat`, `Kursi Terbanyak`), **Filter Waktu Keberangkatan** (`Pagi`/`Siang`/`Sore`/`Malam` sesuai `Asia/Jakarta`), **Filter Kelas Kursi**, serta kartu jadwal **Journey Timeline** lengkap dengan alamat terminal/pool naik — dengan paritas 100% pada `MemoryRepository` dan `PostgresRepository`.
- **Sticky Mobile Bottom Bar, Transparansi Refund & Boarding Pass E-Ticket**: Bilah aksi lengket di bawah layar mobile pada pemilihan kursi `/trips/[tripId]`, kartu kebijakan pembatalan & refund di checkout `/trips/[tripId]/book`, pencarian cepat kode/rute pada `/bookings`, dan tata letak **E-Boarding Pass** baru di `/bookings/[bookingCode]/ticket` lengkap dengan tombol **Salin Kode Tiket** (`aria-live="polite"`).

### Catatan Rilis `v1.0.2`
- **Perbaikan Penjualan Loket & E-Ticket Petugas**: Memperbaiki galat `400` pada `POST /staff/counter` (dukungan `contactEmail` opsional/kosong & konfirmasi terima tunai), serta memperbaiki `403` agar petugas loket dan admin dapat langsung membuka dan mencetak e-ticket `/bookings/[bookingCode]/ticket` setelah penerbitan tiket tunai.
- **Check-In Fleksibel (Kode Tiket & Kode Booking)**: Halaman `/staff/check-in` kini menerima baik **Kode Tiket (12 karakter)** maupun **Kode Booking (8 karakter)** lengkap dengan tombol check-in per kursi dalam satu klik.
- **Perbaikan Master Data Stasiun & Log Server**: Field alamat stasiun opsional tidak lagi gagal validasi saat kosong, dan galat HTTP yang diharapkan (`404`/`403`) tidak lagi tercatat sebagai `Unhandled server error`.
- **UI Konsta iOS v5 & Kejelasan Moda Transportasi**: Memperbaiki status aktif ganda pada bilah navigasi petugas, mengganti singkatan kursi `Eks`/`Eko` dengan nama kelas lengkap (`Eksekutif`/`Bisnis`/`Ekonomi`) beserta legenda kelas & tarif, menampilkan moda transportasi (`Bus`, `Shuttle`, `Kereta`, `Kapal Feri`) secara eksplisit di seluruh halaman tiket/pesanan/manifest, serta merapikan ukuran tombol Konsta iOS dan dropdown jadwal loket otomatis.

### Catatan Rilis `v1.0.1`
- **Perbaikan Fatal SSR/CSR**: Memperbaiki error `snippet_without_render_tag` pada dialog konfirmasi (`ConfirmDialog.svelte`), memperbaiki render ganda pada halaman akun & detail pesanan, memindahkan `<!doctype html>` ke baris pertama `src/app.html`, menyetel `dark={false}` dan scroll dokumen alami pada `AppShell.svelte`, menambahkan `favicon.svg` & `favicon.ico`, serta memperbaiki prefix kunci error i18n (`error.*`) di 17 halaman.
- **Alur Pemesanan Tiket Standar Travel**: Menambahkan `BookingStepper` 4 tahap, tombol tukar asal ↔ tujuan dan durasi perjalanan di halaman pencarian, tombol *"Sama dengan data pemesan"* dan loading state `use:enhance` di checkout, tombol Salin 1-klik rekening & nominal, pratinjau gambar sebelum unggah, dan timeline status pesanan.
- **Halaman Tutorial Pemula (`/guide`)**: Panduan interaktif 6 langkah dari pencarian jadwal hingga check-in & refund, legenda status pesanan, dan FAQ bilingual (`id`/`en`).
- **Konversi Bukti Pembayaran Otomatis ke WebP**: Menggunakan `sharp` di server untuk memvalidasi magic bytes (JPG/PNG/WebP hingga 5 MB), melindungi dari decompression bomb (40 MP), auto-orient EXIF, resize maks. 1600px, menghapus metadata EXIF/GPS, dan menyimpan sebagai `.webp` berkualitas tajam (kualitas 82).

# Changelog — Nusalaju

Seluruh perubahan penting pada proyek **Nusalaju** didokumentasikan pada berkas ini.
Format ini mengikuti standar [Keep a Changelog 1.1.0](https://keepachangelog.com/en/1.1.0/) dan [Semantic Versioning](https://semver.org/).

Setiap kali workflow GitHub Actions **Build Podman Release** (`.github/workflows/build-podman-release.yml`) dijalankan, catatan rilis untuk versi terkait akan diekstrak secara otomatis dari berkas ini ke halaman **GitHub Releases**.

## [1.0.26] - 2026-12-17

### Ditambahkan
- **Mode Dual-Access: Akses Lokal LAN (`http://192.168.130.35:3000`) & Online Cloudflare Tunnel HTTPS Bersamaan**:
  - Menambahkan modul `src/lib/server/security/csrf.ts` (`isHttpsClientRequest`, `getEffectiveRequestOrigin`, `verifyCsrfOrigin`) untuk membedakan trafik HTTP LAN langsung vs HTTPS proxy Cloudflare Tunnel per-request (`X-Forwarded-Proto` / `CF-Visitor`) sambil tetap memblokir serangan CSRF lintas situs (`403 Forbidden`).
  - Memperbarui `vite.config.ts` (`csrf: { trustedOrigins: ['*'] }` yang didelegasikan penuh ke guard ketat `verifyCsrfOrigin()` di `src/hooks.server.ts`), menambahkan variabel opsional `TRUSTED_ORIGINS` di `src/lib/server/config/env.ts`, serta menyesuaikan `src/lib/server/auth/session.ts` dan 7 route server agar cookie `Secure` dan header `Strict-Transport-Security` hanya aktif pada jalur HTTPS sehingga akses HTTP LAN tidak pernah terkunci.
  - Menambahkan pengujian unit `tests/unit/v126-dual-access-lan-cloudflare.test.ts` yang memverifikasi skenario LAN HTTP, Quick Tunnel HTTPS, Named Tunnel HTTPS, `TRUSTED_ORIGINS`, dan penolakan CSRF `https://evil.example`.

### Diubah
- Memperbarui `docs/CLOUDFLARE-TUNNEL.md` (bagian **Mode Dual-Access**), `docs/CONFIGURATION.md` (`TRUSTED_ORIGINS`), `docs/TROUBLESHOOTING.md`, `deploy/podman/.env.*.example`, `CHANGELOG.md`, dan menyinkronkan seluruh referensi versi ke `v1.0.26`.

## [1.0.25] - 2026-12-17

### Ditambahkan
- **Dukungan Penuh Cloudflare Quick Tunnel (Gratis, Tanpa Login, URL Acak `trycloudflare.com`)**:
  - Memperbarui `src/lib/server/config/env.ts` untuk mendukung mode *Dynamic Proxy Origin* resmi `@sveltejs/adapter-node` (`PROTOCOL_HEADER` + `HOST_HEADER` saat `# ORIGIN` dikomentari), serta memutakhirkan `src/lib/server/auth/session.ts`, `src/hooks.server.ts`, dan 6 route server agar cookie `Secure`, HSTS, dan indikator `/super-admin/security` otomatis beradaptasi terhadap protokol HTTPS per-request.
  - Merombak `docs/CLOUDFLARE-TUNNEL.md` dengan tabel perbandingan cepat plus **Opsi A (Quick Tunnel Gratis Tanpa Login & Tanpa Domain)** — lengkap dengan mode terminal, layanan latar belakang `systemd` (`nusalaju-quick-tunnel.service`), proteksi OTP email `--allowed-mail`, serta catatan keterbatasan resmi Cloudflare (maks 200 *in-flight requests* dan SSE tidak didukung pada `trycloudflare.com`) — berdampingan dengan **Opsi B (Named Tunnel Domain Permanen)**.
- **Pengujian Otomatis (`tests/unit/v125-quick-tunnel-docs-sync.test.ts`)**: Menambahkan unit test untuk validasi produksi *Dynamic Proxy Origin*, deteksi cookie `Secure` adaptif, dan sinkronisasi 17 berkas Markdown.

### Diubah
- **Sinkronisasi Penuh 17 Berkas Markdown (`.md`) ke `v1.0.25`**: Menyelaraskan seluruh dokumen yang sebelumnya tertinggal di `v1.0.20` (`SECURITY.md`, `docs/USER-GUIDE.md`, `docs/DEVELOPMENT.md`, `docs/ARCHITECTURE.md`), memperbarui `docs/CONFIGURATION.md`, `docs/TROUBLESHOOTING.md` (Bagian 18 Quick Tunnel), `docs/DEPLOYMENT.md`, `docs/UPDATING.md`, `docs/CHECKLIST.md`, `README.md`, `AGENTS.md`, `CLAUDE.md`, `.github/copilot-instructions.md`, serta template `.env.*.example`.

## [1.0.24] - 2026-12-17

### Diubah
- **Unifikasi Nama Database ke `nusalaju_db` & `nusalaju_db_ro`**: Mengganti penamaan database generik `app_db` / `app_db_ro` / `app_user` di `deploy/podman/.env.patroni-ha.example`, `deploy/podman/.env.universal.example`, `docs/DEPLOYMENT.md`, `docs/CONFIGURATION.md`, `docs/ARCHITECTURE.md`, dan unit test menjadi `nusalaju_db` (Read-Write Primary) dan `nusalaju_db_ro` (Read-Only Replica PgBouncer), lengkap dengan panduan pembuatan database baru serta migrasi aman (`ALTER DATABASE app_db RENAME TO nusalaju_db`) tanpa menyentuh file migrasi historis `migrations/001`–`006_*.sql`.
- **Prioritas Header `CF-Connecting-IP` pada Rate Limiter**: Memperbarui `getClientIp()` di `src/lib/server/security/rate-limit.ts` untuk memprioritaskan header otoritatif `CF-Connecting-IP` sebelum `X-Forwarded-For` dan `X-Real-IP` agar proteksi rate limit tetap akurat dan tahan *spoofing* di belakang Cloudflare Tunnel.

### Ditambahkan
- **Panduan Lengkap Publikasi Online Cloudflare Tunnel (`docs/CLOUDFLARE-TUNNEL.md`)**: Menambahkan dokumentasi langkah demi langkah yang ramah pemula untuk mengonlinekan Nusalaju di AlmaLinux 9.9 (`pg-app-01`) via HTTPS Cloudflare Tunnel (`cloudflared`) tanpa membuka port publik, mencakup instalasi RPM resmi Cloudflare, layanan `systemd` via token dashboard, konfigurasi `ORIGIN` + `PROTOCOL_HEADER` + `HOST_HEADER` + `ADDRESS_HEADER` untuk SvelteKit `adapter-node`, perlindungan Live Chat SSE dari cache, dan verifikasi end-to-end.
- **Troubleshooting Bagian 17 & 18 (`docs/TROUBLESHOOTING.md`)**: Menambahkan solusi untuk galat `FATAL: database "nusalaju_db" does not exist` / PgBouncer `No such database` serta pemecahan masalah Cloudflare Tunnel (`403 CSRF`, `502 Bad Gateway`, `ERR_TOO_MANY_REDIRECTS`, dan port outbound `7844`).
- **Pengujian Otomatis (`tests/unit/v124-nusalaju-db-cloudflare.test.ts`)**: Menambahkan verifikasi regresi untuk unifikasi `nusalaju_db`, prioritas `CF-Connecting-IP`, kelengkapan panduan `docs/CLOUDFLARE-TUNNEL.md`, dan ekstraksi catatan rilis `v1.0.24`.

## [1.0.23] - 2026-12-17

### Diperbaiki
- **Kritis — Eksekusi Otomatis `RUN_MIGRATIONS_ON_START=true` saat Startup**: Mengekstrak runner migrasi ke modul bersama `src/lib/server/db/migrations.ts` dan menghubungkannya ke `export const init: ServerInit` di `src/hooks.server.ts` dengan *bounded retry* (5x percobaan untuk error koneksi/failover Patroni sementara, *fail-fast* untuk error permanen) sebelum menyalakan sweeper. Menghilangkan error `relation "users" does not exist`, `relation "bookings" does not exist`, dan HTTP `500` pada instalasi database PostgreSQL baru.
- **Schema Readiness pada `/api/health`**: `checkClusterHealth()` kini memverifikasi keberadaan tabel inti (`to_regclass('public.users')` & `to_regclass('public.bookings')`) sehingga `/api/health` mengembalikan `503` (`"schemaReady":false`) jika database belum termigrasi, serta menyertakan peran `super_admin` untuk melihat detail klaster RW/RO.

### Ditambahkan
- Menambahkan **Bagian 16** di `docs/TROUBLESHOOTING.md` untuk penanganan error `relation "users" does not exist` / `relation "bookings" does not exist` serta verifikasi log migrasi pada Langkah 6 `docs/DEPLOYMENT.md`.
- Menambahkan unit test `tests/unit/v123-startup-migrations-health.test.ts`.

## [1.0.22] - 2026-12-17

### Diperbaiki
- Memperbaiki kegagalan `curl: (22) 404` saat mengunduh template env dari GitHub Releases: GitHub secara otomatis menambahkan awalan `default` pada aset yang dimulai dengan tanda titik (`.env.*.example` → `default.env.*.example`). Workflow `.github/workflows/build-podman-release.yml` kini menerbitkan aset tanpa titik awal (**`env.patroni-ha.example`** dan **`env.universal.example`**) sehingga URL `curl -fsSLO` 100% deterministik dan tidak dimutasi GitHub.

### Diubah
- Memperbarui `docs/DEPLOYMENT.md`, `docs/UPDATING.md`, `docs/TROUBLESHOOTING.md` (menambah Bagian 15), `README.md`, dan metadata versi seluruh proyek ke **`v1.0.22`**.

## [1.0.21] - 2026-12-17

### Ditambahkan
- Menambahkan 5 bagian pemecahan masalah nyata deploy AlmaLinux 9 & Podman Quadlet di `docs/TROUBLESHOOTING.md` (`cp: cannot stat`, `Unit nusalaju.service not found` + `/usr/libexec/podman/quadlet --dryrun`, GHCR `unauthorized`, perilaku `systemctl enable` pada Quadlet, dan timeout `systemctl start`).
- Menambahkan langkah pemasangan permanen skrip upgrade ke `/usr/local/sbin/nusalaju-update` serta panduan eksplisit repositori/GHCR privat di `docs/DEPLOYMENT.md`.

### Diubah
- Merombak total `docs/DEPLOYMENT.md` menjadi alur linear berurutan dengan pemisahan tegas **`[LAPTOP DEV]`** vs **`[SERVER pg-app-01]`** (Langkah 1 → 7): mengunduh aset langsung dari GitHub Releases via `curl -fsSLO` ke `/tmp/nusalaju-release` tanpa `git clone`, menyalin `.env` & `nusalaju.container` dari hasil unduhan, menjalankan `podman pull` sebelum `systemctl start`, serta menyinkronkan 3 jalur deploy (**Opsi 5A Online GHCR `:latest`**, **Opsi 5B Pinned SemVer**, **Opsi 5C Arsip `.oci.tar.gz` / Offline**).
- Menyinkronkan `docs/UPDATING.md`, `README.md`, konfigurasi Podman, dan dokumen proyek lainnya ke versi `v1.0.21`.

### Diperbaiki
- Menghilangkan celah dokumentasi yang sebelumnya mengasumsikan folder `deploy/podman/` sudah ada di server baru serta menghapus perintah `sed` placeholder yang membingungkan pada unit `nusalaju.container` hasil GitHub Releases.
- Memperbaiki alur instalasi arsip offline `.oci.tar.gz` agar baris `Image=` pada Quadlet disinkronkan otomatis dengan tag hasil `podman load` dan menghapus `AutoUpdate=registry` untuk lingkungan air-gapped.

## [1.0.20] - 2026-12-17

### Ditambahkan
- Memisahkan seluruh catatan rilis dari `README.md` ke berkas **`CHANGELOG.md`** tersendiri berstandar *Keep a Changelog 1.1.0*.
- Menambahkan skrip `scripts/extract-changelog.mjs` (zero-dependency) dan integrasi otomatis pada `.github/workflows/build-podman-release.yml` agar setiap `gh release create` maupun `gh release edit` otomatis menampilkan isi `CHANGELOG.md` versi terkait via `--notes-file` (dengan *fallback* aman ke `--generate-notes`).
- Menambahkan panduan migrasi layanan 5 langkah dari nama lama `transport-reservation` ke **`nusalaju`** di `docs/UPDATING.md` beserta deteksi otomatis unit lama pada `deploy/podman/update-from-release.sh`.

### Diubah
- **Unifikasi Penuh Identitas `nusalaju` di Seluruh Sistem**: Menyeragamkan nama paket (`package.json` → `nusalaju`), unit Podman Quadlet (`deploy/podman/nusalaju.container`), layanan systemd (`nusalaju`), jalur konfigurasi & data server (`/etc/nusalaju/app.env`, `/var/lib/nusalaju/data/payment-proofs`), arsip rilis OCI (`nusalaju-v1.0.20.oci.tar.gz` & `.sha256`), judul GitHub Release (`Nusalaju v1.0.20`), database dev (`nusalaju_dev` di `compose.yml`), `User-Agent` (`nusalaju/v1.0.20`), header lisensi SPDX (`Nusalaju Contributors`), serta seluruh 16 berkas Markdown (`.md`).
- Merampingkan `README.md` agar fokus pada ringkasan arsitektur, mulai cepat, perintah `gh` CLI rilis, dan tautan dokumentasi.

### Keamanan
- Mempertahankan seluruh 6 berkas migrasi historis `migrations/001`–`006_*.sql` secara *byte-identical* (dengan dukungan kompatibilitas pada `scripts/license-tool.ts`) agar verifikasi checksum SHA-256 pada klaster PostgreSQL 18 Patroni HA eksisting tetap 100% aman saat upgrade.

## [1.0.19] - 2026-12-17

### Ditambahkan
- Menambahkan panduan lengkap **Build Podman Release & GitHub CLI (`gh`)** (`gh workflow run`, `gh run watch`, `gh run view --log-failed`, `gh release download`) serta build/ekspor arsip OCI lokal di `docs/DEPLOYMENT.md` dan `docs/UPDATING.md`.
- Menambahkan dukungan flag `--role admin|super_admin` dan pemilihan peran interaktif pada `scripts/create-admin.ts` untuk bootstrap akun produksi PostgreSQL.

### Diubah
- Menyelaraskan seluruh 15 berkas Markdown proyek dengan fitur aktual (`super_admin` 7 rute, 6 migrasi PostgreSQL, 34 *Error Code*, Hero Traveloka full-bleed, dan Live Chat CS 6-status).
- Memperbaiki *drift* `ARG APP_VERSION`, `BODY_SIZE_LIMIT=6M`, direktori `/app/data/payment-proofs`, serta nama skrip aktual (`db:migrate`, `admin:create`).

### Keamanan
- Menolak argumen `--password` secara eksplisit pada `scripts/create-admin.ts` agar kata sandi tidak pernah terekspos di riwayat shell atau daftar proses OS.

## [1.0.18] - 2026-12-17

### Ditambahkan
- **Super Admin Pro (`/super-admin/*`, 7 rute)**: Menambahkan `/super-admin/security` (**Mode Pemeliharaan `503` + `Retry-After: 300`** dengan bypass aman Super Admin & `/api/health`, inspeksi/reset **Rate Limiter** live, audit header HTTP), live `pg_stat_activity` + *Live Write-Read Probe* + ekspor SQL CSV/JSON di `/super-admin/database`, pencarian pengguna + reset sandi + *Emergency Revoke All Other Sessions* di `/super-admin/access`, ekspor audit `/api/super-admin/audit/export` (CSV/JSON aman *OWASP CSV Formula Injection*), filter error `4xx/5xx` & reset telemetri di `/super-admin/traffic`, serta 4 perintah baru *Zero-RCE Safe Shell* (`ratelimit`, `maintenance`, `probe`, `routes`).

### Diubah
- Menghapus seluruh indikator slideshow hero dan meningkatkan pemilih moda menjadi *connected tab strip* ala Traveloka pada `LandingHeroSearch.svelte`.

### Diperbaiki
- Memperbaiki bug layout `/search` pada `AppShell.svelte` agar `/` dan `/search` sama-sama menggunakan container *full-bleed* (`0px` *layout shift*).

## [1.0.17] - 2026-12-17

### Ditambahkan
- Peran baru **`super_admin`** (`migrations/006_super_admin_role.sql`, akun demo `superadmin@demo.test`) terisolasi penuh pada `/super-admin/*` dan `/api/super-admin/*`.
- Database & Inspektor SQL baca-saja (`SELECT`/`EXPLAIN`/`SHOW`, transaksi `READ ONLY`, `statement_timeout = '3000ms'`, batas 100 baris, redaksi `password_hash`/`token_hash`), telemetri HTTP live (ring buffer O(1) 1.000 sampel + `monitorEventLoopDelay`), *Zero-RCE Safe Shell*, tata kelola peran, dan pencabutan sesi global.

### Keamanan
- Penjaga *anti-privilege-escalation* (`403`) mencegah `admin` menyentuh akun `super_admin` serta penjaga `LAST_SUPER_ADMIN` (`409`).

## [1.0.16] - 2026-12-16

### Ditambahkan
- Hero full-bleed bergaya Traveloka dengan 4 foto fotografi asli Indonesia dari Wikimedia Commons (WebP `768w`/`1600w`, atribusi di `ATTRIBUTION.md`), `static/robots.txt`, `/sitemap.xml` dinamis, dan `<html lang>` dinamis via `transformPageChunk`.

### Diperbaiki
- Hardening audit Live Chat CS: guard kepemilikan `reopenSupportTicketService`, reset `queuedAt` saat membalas tiket `resolved` tanpa petugas, guard `TICKET_CLOSED` pada `cancelTakeoverService`, sweeper 30 detik, guard `syncInFlight` SSE, dan batas `MAX_LISTENERS_PER_TICKET = 50`.

## [1.0.15] - 2026-12-16

### Ditambahkan
- Migrasi aditif `migrations/005_support_attribution_and_requeue.sql` (`first_claimed_at`, `last_handled_by_staff_id`, `queued_at`) dan *Single Source of Truth* 6-status `getSupportAssignmentDisplayState()`.

### Diperbaiki
- Reset timer antrean 15 menit saat *requeue* (`release`), kelayakan CSAT untuk sesi yang pernah ditangani petugas sebelum dikembalikan ke antrean, serta penolakan *self-claim* (`403 SUPPORT_SELF_CLAIM_FORBIDDEN`).

## [1.0.14] - 2026-12-16

### Ditambahkan
- Pembatasan 1 sesi Live Chat CS aktif per pelanggan (`migrations/004_support_session_automation.sql` + partial unique index `uq_support_one_active_per_user`).
- Penutupan otomatis 15 menit antrean dan 5 menit konfirmasi selesai (`closedByRole: 'system'`) lengkap dengan hitung mundur langsung.
- Alur konfirmasi ambil alih sesi dua arah antar petugas CS dengan eskalasi supervisor (`admin`) setelah 120 detik.

### Diperbaiki
- Status kontradiktif tiket ditutup tanpa petugas (`support.noAgentClosed`), perbaikan interpolasi `{agent}`, dan validasi parameter i18n pada `scripts/i18n-check.ts`.

## [1.0.13] - 2026-12-16

### Ditambahkan
- Input nomor HP khusus angka real-time (`PhoneInput.svelte`), kasir tunai loket bebas ambigu (`CashPaymentBox.svelte`), serta perombakan Live Chat CS (`migrations/003_support_live_session.sql`) dengan kepemilikan agen eksklusif, timeline event sistem, transkrip read-only, dan survei CSAT 1–5 bintang.

## [1.0.12] - 2026-12-16

### Ditambahkan
- Identitas merek **Nusalaju** (`BrandLogo.svelte`, warna harga `#C2410C` WCAG 2.2 AA, footer 4 kolom `#1C2930`), Pusat Bantuan inline `/support`, dan obrolan CS real-time via SSE aman PgBouncer (`support-hub.ts`, tanpa `LISTEN/NOTIFY`).

## [1.0.11] - 2026-12-16

### Diubah & Diperbaiki
- Perbaikan *double focus outline* (`@layer base` Tailwind v4 + Konsta UI iOS), pemilih bahasa dropdown berbendera (`LanguageSwitcher.svelte`), penghapusan scrollbar horizontal mobile (`.no-scrollbar`), *dynamic import* `jsqr`, serta cache aset statis 7 hari.

## [1.0.10] - 2026-12-16

### Ditambahkan
- Tombol salin 1-klik (`CopyCodeButton.svelte`), pemindai QR lintas perangkat (`QrCameraScanner.svelte`), Pusat Bantuan & CS (`migrations/002_support_tickets.sql`), serta komponen halaman utama modular (`src/lib/components/landing/`).

## [1.0.8] - 2026-12-16

### Diperbaiki
- Perbaikan panel denah kursi armada `/admin/vehicles` agar tetap terbuka secara *in-place* saat toggle kursi, penambahan mode batch pilih banyak (`Shift+Click`), dan notifikasi `AdminToast.svelte`.

## [1.0.7] - 2026-12-16

### Ditambahkan & Keamanan
- Sinkronisasi alur lintas peran tanpa jalan buntu `403`, *sliding-window rate limiter*, header keamanan HTTP OWASP, penyembunyian IP internal Patroni di `/api/health` publik, serta rilis otomatis `:latest` + `update-from-release.sh`.

## [1.0.6] - 2026-12-16

### Ditambahkan
- Shell navigasi terpadu `AdminShell` & `StaffShell`, preset armada & inspektor kursi visual, serta overhaul panel `/admin/**` dan `/staff/**`.

## [1.0.5] - 2026-12-16

### Ditambahkan
- `AccountShell`, `PasswordInput` aksesibel, validasi konfirmasi kata sandi, strip tanggal cepat 8 slot, dan pembaruan `/guide`.

## [1.0.4] - 2026-12-16

### Ditambahkan
- Komponen `JourneyTimeline`, halaman `/guide` dinamis, serta workflow `.github/workflows/ci.yml` dan `.github/workflows/build-podman-release.yml`.

## [1.0.3] - 2026-12-16

### Diubah
- Standar kontras WCAG 2.2 AA (`#0066CC`), pencarian lengkap (urutan, filter waktu/kelas), *sticky mobile bottom bar*, dan E-Boarding Pass.

## [1.0.2] - 2026-12-16

### Diperbaiki
- Perbaikan penjualan loket tunai, check-in fleksibel (kode tiket 12 karakter & kode booking 8 karakter), dan kejelasan label moda transportasi.

## [1.0.1] - 2026-12-16

### Ditambahkan & Diperbaiki
- Perbaikan SSR/CSR awal, `BookingStepper` 4 tahap, halaman `/guide`, dan konversi otomatis bukti transfer ke WebP (`sharp`, strip EXIF/GPS).

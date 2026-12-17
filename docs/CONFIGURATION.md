# Referensi Konfigurasi Variabel Lingkungan (`CONFIGURATION.md`)

Seluruh variabel lingkungan dibaca dan divalidasi secara terpusat di `src/lib/server/config/env.ts`. Variabel berikut selaras 1-ke-1 dengan `deploy/podman/.env.patroni-ha.example` dan `deploy/podman/.env.universal.example`.

## Variabel Wajib / Utama (Dikonfigurasi di `app.env`)

| Variabel | Wajib | Default | Keterangan |
| --- | --- | --- | --- |
| `DATA_SOURCE` | Tidak | `memory` | Driver penyimpanan: `memory` (dev/demo) atau `postgres` (produksi). |
| `DATABASE_URL` | Ya (jika `postgres`) | — | Connection string PostgreSQL Read-Write (Primary / VIP PgBouncer `app_db`). |
| `DATABASE_URL_RO` | Tidak | — | Connection string PostgreSQL Read-Only (Replica / VIP PgBouncer `app_db_ro`). Jika kosong atau gagal, fallback otomatis ke `DATABASE_URL`. |
| `DB_PREPARE` | Tidak | `false` | **Wajib `false`** saat memakai PgBouncer transaction pooling. |
| `DB_POOL_MAX` | Tidak | `10` | Jumlah maksimum koneksi per pool (`postgres.js`). |
| `DB_CONNECT_TIMEOUT` | Tidak | `10` | Timeout koneksi awal database (detik). |
| `DB_IDLE_TIMEOUT` | Tidak | `20` | Timeout koneksi idle sebelum ditutup (detik). |
| `DB_MAX_LIFETIME` | Tidak | `1800` | Umur maksimum koneksi pool (detik). |
| `SESSION_SECRET` | Ya (produksi) | auto (dev) | Rahasia kriptografi minimal 32 karakter (`openssl rand -hex 32`). |
| `ORIGIN` | Ya (produksi) | — | URL publik aplikasi untuk proteksi CSRF `adapter-node` (mis. `http://192.168.130.35:3000` atau `https://tiket.contoh.id`). |
| `DEFAULT_LOCALE` | Tidak | `id` | Bahasa default: `id` atau `en`. |
| `APP_TIMEZONE` | Tidak | `Asia/Jakarta` | Zona waktu IANA untuk tampilan & input jadwal. Database tetap menyimpan UTC. |
| `RUN_MIGRATIONS_ON_START` | Tidak | `true` | Menjalankan migrasi SQL idempoten otomatis saat startup (dengan advisory lock PostgreSQL). |
| `UPDATE_CHECK_ENABLED` | Tidak | `false` | Aktifkan pengecekan rilis terbaru GitHub di `/admin/cluster-health`. |
| `GITHUB_REPO` | Tidak | — | Format `OWNER/REPO` jika `UPDATE_CHECK_ENABLED=true`. |
| `LOG_LEVEL` | Tidak | `info` | Level log terstruktur JSON: `debug`, `info`, `warn`, `error`. |

## Variabel Runtime Kontainer (Diatur di `Containerfile`)

| Variabel | Default di Image | Keterangan |
| --- | --- | --- |
| `NODE_ENV` | `production` | Mode runtime Node.js. |
| `HOST` | `0.0.0.0` | Alamat bind HTTP `adapter-node`. |
| `PORT` | `3000` | Port HTTP aplikasi (berdampingan aman dengan Zabbix di `8080`). |
| `BODY_SIZE_LIMIT` | `4M` | Batas ukuran body HTTP (mendukung unggah bukti transfer maks. 5 MB (otomatis dikonversi ke WebP)). |
| `DATA_DIR` | `/app/data` | Direktori persisten untuk `uploads/proofs/`. |
| `APP_VERSION` | `v1.0.6` | Versi aplikasi hasil `ARG APP_VERSION` saat build image. |

# Referensi Konfigurasi Variabel Lingkungan (`CONFIGURATION.md`)

Seluruh variabel lingkungan dibaca dan divalidasi secara terpusat di `src/lib/server/config/env.ts` (Zod v4). Tidak ada modul lain di `src/` yang membaca `process.env` secara langsung. Variabel berikut selaras 1-ke-1 dengan `deploy/podman/.env.patroni-ha.example`, `deploy/podman/.env.universal.example`, dan `deploy/podman/Containerfile`.

## Variabel Utama & Basis Data (Dikonfigurasi di `/etc/nusalaju/app.env`)

| Variabel | Wajib | Default | Keterangan |
| --- | --- | --- | --- |
| `DATA_SOURCE` | Ya (produksi: `postgres`) | `memory` | Driver penyimpanan: `memory` (dev/demo lokal) atau `postgres` (produksi). Di `NODE_ENV=production`, startup menolak fallback ke `memory`. |
| `DATABASE_URL` | Ya (jika `postgres`) | — | Connection string PostgreSQL Read-Write (Primary / VIP PgBouncer `nusalaju_db`). Mendukung `DATABASE_URL_FILE`. |
| `DATABASE_URL_RO` | Tidak | — | Connection string PostgreSQL Read-Only (Replica / VIP PgBouncer `nusalaju_db_ro`). Jika kosong atau gagal, fallback otomatis ke `DATABASE_URL`. |
| `DB_PREPARE` | Tidak | `false` | **Wajib `false`** saat memakai PgBouncer `pool_mode = transaction`. |
| `DB_POOL_MAX` | Tidak | `10` | Jumlah maksimum koneksi per pool (`postgres.js`). |
| `DB_CONNECT_TIMEOUT` | Tidak | `10` | Timeout koneksi awal database (detik). |
| `DB_IDLE_TIMEOUT` | Tidak | `20` | Timeout koneksi idle sebelum ditutup (detik). |
| `DB_MAX_LIFETIME` | Tidak | `1800` | Umur maksimum koneksi pool (detik). |
| `SESSION_SECRET` | Ya (produksi) | auto (dev) | Rahasia kriptografi minimal 32 karakter (`openssl rand -hex 32`). Mendukung `SESSION_SECRET_FILE`. |
| `ORIGIN` | Ya (produksi) | — | URL publik aplikasi untuk proteksi CSRF `adapter-node` dan flag cookie `Secure` (mis. `http://192.168.130.35:3000` atau `https://tiket.contoh.id`). |
| `DEFAULT_LOCALE` | Tidak | `id` | Bahasa default antarmuka: `id` atau `en`. |
| `APP_TIMEZONE` | Tidak | `Asia/Jakarta` | Zona waktu IANA untuk tampilan & input jadwal. Database tetap menyimpan stempel waktu UTC. |
| `RUN_MIGRATIONS_ON_START` | Tidak | `true` | Menjalankan migrasi SQL idempoten (`001`–`006`) otomatis saat startup dengan *advisory lock* PostgreSQL. |
| `UPDATE_CHECK_ENABLED` | Tidak | `false` | Mengaktifkan pengecekan rilis GitHub baca-saja di `/admin/cluster-health`. |
| `GITHUB_REPO` | Tidak | — | Format `OWNER/REPO` jika `UPDATE_CHECK_ENABLED=true`. |
| `LOG_LEVEL` | Tidak | `info` | Level log terstruktur JSON: `debug`, `info`, `warn`, `error`. |

## Variabel Otomatisasi Live Chat CS

| Variabel | Wajib | Default | Keterangan |
| --- | --- | --- | --- |
| `SUPPORT_QUEUE_TIMEOUT_MINUTES` | Tidak | `15` | Batas waktu antrean sebelum tiket `open` tanpa petugas ditutup otomatis oleh *sweeper* (di-reset saat *requeue*). |
| `SUPPORT_RESOLVE_TIMEOUT_MINUTES` | Tidak | `5` | Batas waktu konfirmasi pelanggan sebelum tiket `resolved` ditutup otomatis oleh sistem. |
| `SUPPORT_TAKEOVER_ESCALATION_SECONDS` | Tidak | `120` | Masa tunggu (detik) sebelum `admin` dapat melakukan eskalasi *force takeover* atas permintaan pengambilalihan yang belum direspons. |

## Variabel Runtime Kontainer (Diatur di `deploy/podman/Containerfile`)

| Variabel | Default di Image | Keterangan |
| --- | --- | --- |
| `NODE_ENV` | `production` | Mode runtime Node.js. |
| `HOST` | `0.0.0.0` | Alamat bind HTTP `adapter-node`. |
| `PORT` | `3000` | Port HTTP aplikasi (berdampingan aman dengan Zabbix di port `8080`). |
| `BODY_SIZE_LIMIT` | `6M` | Batas ukuran body HTTP (mendukung unggah bukti transfer hingga 5 MB yang otomatis dikonversi ke WebP). |
| `DATA_DIR` | `/app/data` | Direktori persisten di dalam kontainer; bukti pembayaran disimpan pada `/app/data/payment-proofs`. |
| `APP_VERSION` | `v1.0.26` | Versi aplikasi hasil `ARG APP_VERSION` saat build image Podman. |

## Variabel Reverse Proxy & Cloudflare Tunnel (`@sveltejs/adapter-node`)

Tambahkan variabel berikut pada `/etc/nusalaju/app.env` saat mempublikasikan aplikasi di balik **Cloudflare Tunnel** (lihat [docs/CLOUDFLARE-TUNNEL.md](CLOUDFLARE-TUNNEL.md)):

| Variabel | Rekomendasi Cloudflare Tunnel | Keterangan |
| --- | --- | --- |
| `ORIGIN` | `https://nusalaju.domainanda.com` *(atau dikomentari `# ORIGIN=` untuk Quick Tunnel)* | Domain publik HTTPS (tanpa `/` di akhir). Untuk **Quick Tunnel** ber-URL acak, **komentari** baris `ORIGIN` (jangan biarkan `ORIGIN=` kosong!) dan aktifkan `PROTOCOL_HEADER` + `HOST_HEADER`. |
| `PROTOCOL_HEADER` | `x-forwarded-proto` | Header protokol dari proxy tepercaya agar `adapter-node` mengenali skema `https`. |
| `HOST_HEADER` | `x-forwarded-host` | Header host publik dari proxy tepercaya. |
| `ADDRESS_HEADER` | `cf-connecting-ip` | Header IP pengunjung asli dari Cloudflare Edge (juga diprioritaskan otomatis oleh *rate limiter* Nusalaju). |
| `TRUSTED_ORIGINS` | *(opsional, dipisah koma)* | Allowlist origin tambahan untuk guard CSRF adaptif `verifyCsrfOrigin()` (`v1.0.26`) pada mode **Dual-Access** LAN + multi-domain Cloudflare Tunnel. |

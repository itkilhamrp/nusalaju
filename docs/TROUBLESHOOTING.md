# Pemecahan Masalah (`TROUBLESHOOTING.md`)

## 1. Error `prepared statement "..." already exists` di PostgreSQL / PgBouncer

- **Penyebab**: `DB_PREPARE=true` saat terhubung ke PgBouncer mode `transaction` pooling.
- **Solusi**: Pastikan `DB_PREPARE=false` pada `/etc/nusalaju/app.env`, lalu restart layanan:
  ```bash
  sudo systemctl restart nusalaju
  ```

## 2. Error CSRF `Cross-site POST form submissions are forbidden`

- **Penyebab**: Nilai `ORIGIN` di `/etc/nusalaju/app.env` tidak cocok dengan URL yang dibuka di browser (berbeda protokol `http`/`https`, alamat IP, domain, atau port).
- **Solusi**: Samakan `ORIGIN` dengan URL akses sebenarnya (contoh `ORIGIN=http://192.168.130.35:3000` atau `ORIGIN=https://tiket.domain.id`) lalu restart layanan.

## 3. Izin Ditolak (*Permission Denied*) saat Unggah Bukti Pembayaran di AlmaLinux 9.9

- **Penyebab**: Label SELinux atau kepemilikan direktori `/var/lib/nusalaju/data/payment-proofs` tidak sesuai UID/GID `1000` (`node`).
- **Solusi**:
  ```bash
  sudo mkdir -p /var/lib/nusalaju/data/payment-proofs
  sudo chown -R 1000:1000 /var/lib/nusalaju/data
  ```
  Pastikan unit Quadlet memakai suffix `:Z` (`Volume=/var/lib/nusalaju/data:/app/data:Z`).

## 4. Port `3000` Bentrok atau Tidak Dapat Diakses dari Jaringan

Periksa proses yang menggunakan port `3000` dan aturan `firewalld` (Zabbix tetap aman di port `8080`):

```bash
sudo ss -tlnp | grep 3000
sudo firewall-cmd --list-ports
```

## 5. Melihat Log Aplikasi di AlmaLinux 9.9

```bash
sudo journalctl -u nusalaju -f --no-pager
```

## 6. Kegagalan `gh workflow run build-podman-release.yml` atau Push GHCR `403`

- **Error `Invalid SemVer tag`**: Input `-f version=...` wajib berawalan `v` dan mengikuti format SemVer (contoh benar: `-f version=v1.0.26`, salah: `1.0.26`).
- **Error `403 Permission denied` saat push ke `ghcr.io` atau `gh release create`**: Buka **Settings → Actions → General → Workflow permissions** di repositori GitHub dan aktifkan *Read and write permissions* (diperlukan untuk `packages: write` dan `contents: write`).
- **Melihat penyebab tepat dari terminal**:
  ```bash
  gh run list --workflow=build-podman-release.yml --limit 5
  gh run view <RUN_ID> --log-failed
  ```

## 7. Aplikasi Menampilkan Halaman `503` (Mode Pemeliharaan Aktif)

- **Penyebab**: **Maintenance Mode** sedang diaktifkan oleh Super Admin di `/super-admin/security`.
- **Solusi**: Buka `/login` (dikecualikan otomatis dari blokir `503`), masuk menggunakan akun **`super_admin`**, buka `/super-admin/security`, lalu matikan Mode Pemeliharaan. Endpoint `/api/health` juga tetap mengembalikan `200 OK` agar *healthcheck* Podman tidak me-restart kontainer.

## 8. Pengguna atau IP Terkena `429 RATE_LIMITED`

- **Penyebab**: Batas *sliding-window rate limiter* terlampaui pada `/login` (10/15 menit), `/register` (5/15 menit), `/account/password` (8/15 menit), atau `/staff/check-in` (60/menit).
- **Solusi**: Tunggu hingga jendela waktu habis, atau masuk sebagai **Super Admin** ke `/super-admin/security` untuk menginspeksi bucket aktif dan mereset bucket IP terkait secara selektif (atau menjalankan perintah `ratelimit` di `/super-admin/shell`).

## 9. Gagal Membuat Akun Admin/Super Admin via `create-admin.mjs`

- **Error `Passing passwords via CLI arguments is forbidden`**: Demi keamanan, jangan lewatkan `--password` lewat argumen baris perintah; jalankan secara interaktif dengan `-it`:
  ```bash
  sudo podman exec -it nusalaju node tools/create-admin.mjs --role super_admin
  ```
- **Error `DATABASE_URL is required`**: Pastikan dijalankan di dalam kontainer yang memuat `app.env` atau `.env` lokal sudah memiliki `DATABASE_URL`.

## 10. Error `cp: cannot stat 'deploy/podman/...'` saat Deploy di Server Baru

- **Penyebab**: Server produksi baru tidak memiliki hasil `git clone`, sehingga folder relatif `deploy/podman/` memang tidak ada di direktori kerja server.
- **Solusi**: Ikuti **Langkah 2** di `docs/DEPLOYMENT.md` untuk mengunduh aset rilis langsung dari GitHub Releases ke `/tmp/nusalaju-release/` memakai `curl -fsSLO` (atau `gh release download` + `scp` jika repositori privat), lalu salin dari `/tmp/nusalaju-release/`.

## 11. Error `Failed to start nusalaju.service: Unit nusalaju.service not found.`

- **Penyebab**: File `/etc/containers/systemd/nusalaju.container` belum tersalin, salah nama ekstensi, terdapat kesalahan sintaks Quadlet, atau belum menjalankan `systemctl daemon-reload`.
- **Solusi**:
  ```bash
  ls -la /etc/containers/systemd/nusalaju.container
  sudo /usr/libexec/podman/quadlet --dryrun
  sudo systemctl daemon-reload
  sudo systemctl cat nusalaju | head -n 20
  sudo systemctl start nusalaju
  ```

## 12. Error `initializing source docker://ghcr.io/...: unauthorized` atau `manifest unknown`

- **Penyebab**: Package GHCR masih berstatus **Private** sehingga server ditolak saat menarik image tanpa autentikasi, atau tag yang diminta belum diterbitkan oleh workflow `Build Podman Release`.
- **Solusi**:
  - Ubah visibilitas package GHCR menjadi **Public** di GitHub (**Packages → Package settings → Change visibility**), **atau**
  - Login di server menggunakan GitHub PAT ber-scope `read:packages`:
    ```bash
    echo "<GITHUB_PAT>" | sudo podman login ghcr.io -u "<GITHUB_USERNAME>" --password-stdin
    ```
  - Atau gunakan **Opsi 5C** di `docs/DEPLOYMENT.md` dengan mengunduh arsip `nusalaju-v1.0.26.oci.tar.gz` dan memuatnya via `podman load`.

## 13. Error saat Menjalankan `systemctl enable nusalaju`

- **Penyebab**: Unit yang dihasilkan Podman Quadlet bersifat *generated/transient* sehingga `systemctl enable` memang tidak berlaku (menampilkan pesan `The unit files have no installation config`).
- **Solusi**: Ini perilaku normal Podman Quadlet. Bagian `[Install] WantedBy=multi-user.target` di `/etc/containers/systemd/nusalaju.container` otomatis membuat layanan menyala saat server reboot segera setelah `sudo systemctl daemon-reload`.

## 14. `systemctl start nusalaju` Timeout (`TimeoutStartSec`) pada Instalasi Pertama

- **Penyebab**: Koneksi jaringan server lambat saat menarik image OCI pertama kali di balik `systemctl start`, sehingga melampaui batas `TimeoutStartSec=120`.
- **Solusi**: Tarik image secara eksplisit terlebih dahulu agar progres terlihat di terminal, lalu jalankan layanan:
  ```bash
  sudo podman pull "$(awk -F= '/^Image=/ {print $2}' /etc/containers/systemd/nusalaju.container)"
  sudo systemctl start nusalaju
  ```

## 15. Error `curl: (22) 404` saat Mengunduh File `.env.*.example` dari GitHub Releases

- **Penyebab**: GitHub Releases secara otomatis mengubah nama aset yang diawali tanda titik (`.`) dengan menambahkan awalan `default` (misalnya `.env.patroni-ha.example` pada rilis sebelum `v1.0.23` berubah menjadi `default.env.patroni-ha.example`).
- **Solusi**:
  - Mulai **`v1.0.23`**, nama aset rilis sudah diseragamkan tanpa titik awal: **`env.patroni-ha.example`** dan **`env.universal.example`**.
  - Jika Anda mengunduh dari rilis lama (`v1.0.21` atau lebih awal), gunakan nama `default.env.patroni-ha.example` atau `default.env.universal.example`.

## 16. Error `500` / `relation "users" does not exist` atau `relation "bookings" does not exist`

- **Penyebab**: Skema tabel PostgreSQL belum terbentuk di database target (misalnya pada instalasi `v1.0.22` ke bawah atau jika `RUN_MIGRATIONS_ON_START=false` di `/etc/nusalaju/app.env`).
- **Solusi**:
  - Mulai **`v1.0.23`**, `RUN_MIGRATIONS_ON_START=true` otomatis menjalankan seluruh 6 migrasi saat container menyala dan `/api/health` menampilkan `"schemaReady":true`.
  - Anda juga dapat menjalankan migrasi secara eksplisit kapan saja:
    ```bash
    sudo podman exec -it nusalaju node tools/migrate.mjs
    ```

## 17. Error `FATAL: database "nusalaju_db" does not exist` atau PgBouncer `No such database`

- **Penyebab**: Mulai `v1.0.24`, nama database standar Nusalaju adalah **`nusalaju_db`** (dan alias baca **`nusalaju_db_ro`** pada PgBouncer). Galat ini muncul jika database belum dibuat di PostgreSQL 18 Primary atau entri `[databases]` pada `pgbouncer.ini` masih memakai nama lama (`app_db`).
- **Solusi**:
  - **Instalasi baru**: Buat database di node Primary PostgreSQL (`CREATE DATABASE nusalaju_db;`), lalu daftarkan `nusalaju_db` dan `nusalaju_db_ro` pada `/etc/pgbouncer/pgbouncer.ini` dan jalankan `RELOAD;` di konsol admin PgBouncer.
  - **Upgrade dari instalasi lama yang masih memakai `app_db`** (tanpa kehilangan data):
    1. Hentikan sementara layanan aplikasi: `sudo systemctl stop nusalaju`.
    2. Di PostgreSQL Primary, rename database: `ALTER DATABASE app_db RENAME TO nusalaju_db;`.
    3. Ubah pemetaan `[databases]` di `pgbouncer.ini` menjadi `nusalaju_db` & `nusalaju_db_ro`, lalu muat ulang PgBouncer.
    4. Perbarui `DATABASE_URL` dan `DATABASE_URL_RO` di `/etc/nusalaju/app.env` ke `nusalaju_db` / `nusalaju_db_ro`, lalu jalankan `sudo systemctl start nusalaju`.

## 18. Masalah Publikasi Online Cloudflare Tunnel (`403 CSRF`, `502 Bad Gateway`, Redirect Loop, Port `7844`)

- **Error `403 Cross-site POST form submissions are forbidden` saat login/booking lewat domain**:
  - Pastikan `/etc/nusalaju/app.env` berisi `ORIGIN=https://nusalaju.domainanda.com` (tanpa `/` di akhir), `PROTOCOL_HEADER=x-forwarded-proto`, `HOST_HEADER=x-forwarded-host`, dan `ADDRESS_HEADER=cf-connecting-ip`, lalu jalankan `sudo systemctl restart nusalaju`.
  - Mulai **`v1.0.26`**, mode **Dual-Access** otomatis aktif via `verifyCsrfOrigin()` sehingga **`http://192.168.130.35:3000`** (lokal LAN) dan **Cloudflare Tunnel HTTPS** dapat melakukan login & booking secara bersamaan pada satu kontainer. Pastikan `PROTOCOL_HEADER=x-forwarded-proto` dan `HOST_HEADER=x-forwarded-host` aktif di `/etc/nusalaju/app.env` (lihat `docs/CLOUDFLARE-TUNNEL.md`).
- **Error `502 Bad Gateway` dari Cloudflare**:
  - Pastikan kontainer Nusalaju aktif (`sudo systemctl status nusalaju`) dan merespons di `curl -fsS http://127.0.0.1:3000/api/health`.
  - Pastikan tipe layanan pada **Public Hostname** di Cloudflare Dashboard adalah **`HTTP`** dengan URL **`127.0.0.1:3000`** (bukan `HTTPS`).
- **Error `ERR_TOO_MANY_REDIRECTS`**:
  - Di Cloudflare Dashboard → **SSL/TLS → Overview**, ubah mode dari *Flexible* ke **Full** atau **Full (Strict)**.
- **Status konektor di Dashboard tetap *Down* / *Inactive***:
  - Periksa log `sudo journalctl -u cloudflared -n 50 --no-pager` dan jalankan `sudo cloudflared tunnel diag`. Pastikan firewall jaringan/ISP mengizinkan trafik **keluar (*outbound*)** pada port **`7844` (TCP & UDP)** dan **`443` (TCP)**.
- **Error `Invalid ORIGIN: ''` saat memakai Quick Tunnel (`trycloudflare.com`)**:
  - Jangan menyisakan `ORIGIN=` kosong di `/etc/nusalaju/app.env`. **Komentari** baris tersebut menjadi `# ORIGIN=...` lalu aktifkan `PROTOCOL_HEADER=x-forwarded-proto`, `HOST_HEADER=x-forwarded-host`, dan `ADDRESS_HEADER=cf-connecting-ip`, kemudian `sudo systemctl restart nusalaju`.
- **Live Chat CS tidak muncul real-time saat memakai Quick Tunnel (`trycloudflare.com`)**:
  - Edge `trycloudflare.com` secara resmi tidak mendukung *Server-Sent Events* (SSE). Gunakan **Opsi B (Named Tunnel)** di `docs/CLOUDFLARE-TUNNEL.md` untuk Live Chat SSE real-time penuh.

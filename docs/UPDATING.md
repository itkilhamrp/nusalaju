# Panduan Upgrade & Rollback (`UPDATING.md`)

Setiap rilis GitHub Actions (`Build Podman Release`) mempublikasikan image ke GHCR dengan **dua tag sekaligus** (`:vX.Y.Z` dan `:latest`) serta menghasilkan **6 aset rilis**:

1. `transport-reservation-<version>.oci.tar.gz` — Arsip image OCI siap `podman load`.
2. `transport-reservation-<version>.oci.tar.gz.sha256` — Checksum SHA-256 arsip OCI.
3. `transport-reservation.container` — Unit Podman Quadlet (default `:latest` + `AutoUpdate=registry`).
4. `.env.patroni-ha.example` — Template env Patroni HA + PgBouncer.
5. `.env.universal.example` — Template env universal PostgreSQL.
6. `update-from-release.sh` — Skrip upgrade aman dengan *backup* & *auto-rollback*.

## 1. Upgrade Otomatis Tanpa Mengetik Versi (Direkomendasikan)

### Cara A — Menggunakan Podman Auto-Update (Bawaan Quadlet)

Jika unit Quadlet Anda memakai `:latest` dan `AutoUpdate=registry`:

```bash
sudo podman auto-update
```

Untuk menjalankan pembaruan otomatis secara berkala tanpa campur tangan manual:

```bash
sudo systemctl enable --now podman-auto-update.timer
```

### Cara B — Menggunakan `update-from-release.sh` (Dengan Auto-Rollback)

Skrip `update-from-release.sh` bisa dijalankan **tanpa argumen sama sekali** — skrip akan mendeteksi nama repositori `ghcr.io/owner/repo` dari file Quadlet aktif dan otomatis menarik versi terbaru (`:latest`):

```bash
sudo ./update-from-release.sh
```

Atau sebutkan repositori secara eksplisit (tetap otomatis mengambil `:latest`):

```bash
sudo ./update-from-release.sh OWNER/REPO
```

### Cara C — Ambil Tag Rilis Terbaru Otomatis via GitHub API (Kunci ke Tag SemVer Terbaru)

Jika ingin selalu naik ke versi terbaru **sekaligus mengunci file Quadlet ke nomor tag rilis terbaru** (misalnya `v1.0.7`) tanpa mengetik nomor versi secara manual:

```bash
sudo ./update-from-release.sh --resolve-latest OWNER/REPO
```

## 2. Upgrade ke Versi Tertentu (Pinned SemVer)

```bash
sudo ./update-from-release.sh v1.0.7 OWNER/REPO
```

## 3. Upgrade Offline (Via Arsip `.oci.tar.gz`)

Unduh arsip `.oci.tar.gz` beserta file `.sha256` ke folder yang sama, lalu jalankan:

```bash
sudo ./update-from-release.sh --offline ./transport-reservation-v1.0.7.oci.tar.gz
```

## Cara Kerja Pengaman Skrip Upgrade

1. Mencadangkan `/etc/containers/systemd/transport-reservation.container` dan `/etc/transport-reservation/app.env` dengan stempel waktu.
2. Memverifikasi checksum SHA-256 (mode offline) atau menarik image terbaru dari GHCR (mode online).
3. Memperbarui baris `Image=` pada file Quadlet, menjalankan `systemctl daemon-reload` dan `systemctl restart transport-reservation`.
4. Memeriksa `GET /api/health` hingga 60 detik. Jika gagal, skrip **otomatis mengembalikan** file Quadlet sebelumnya dan me-restart layanan.

## Rollback Manual

Jika perlu kembali ke versi sebelumnya kapan saja:

```bash
ls -lt /etc/containers/systemd/transport-reservation.container.bak.*
sudo cp -a /etc/containers/systemd/transport-reservation.container.bak.<TIMESTAMP> \
  /etc/containers/systemd/transport-reservation.container
sudo systemctl daemon-reload
sudo systemctl restart transport-reservation
```

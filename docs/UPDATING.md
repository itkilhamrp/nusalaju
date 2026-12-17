# Panduan Upgrade & Rollback (`UPDATING.md`)

Setiap eksekusi workflow GitHub Actions **`Build Podman Release`** (`.github/workflows/build-podman-release.yml`) mempublikasikan image ke GHCR dengan **dua tag sekaligus** (`:vX.Y.Z` dan `:latest`) serta menerbitkan **6 aset rilis**:

1. `transport-reservation-<version>.oci.tar.gz` — Arsip image OCI siap `podman load`.
2. `transport-reservation-<version>.oci.tar.gz.sha256` — Checksum SHA-256 arsip OCI.
3. `transport-reservation.container` — Unit Podman Quadlet (default `:latest` + `AutoUpdate=registry`).
4. `.env.patroni-ha.example` — Template env Patroni HA + PgBouncer.
5. `.env.universal.example` — Template env PostgreSQL tunggal.
6. `update-from-release.sh` — Skrip upgrade aman dengan *backup* otomatis & *auto-rollback*.

---

## 1. Menerbitkan Rilis Baru via GitHub CLI (`gh`) Sebelum Upgrade

Sebelum memperbarui server produksi, picu build rilis terbaru dari terminal pengembangan Anda:

```bash
# Memicu Build Podman Release (otomatis membaca versi package.json atau tentukan -f version=v1.0.19)
gh workflow run build-podman-release.yml --ref main -f version=v1.0.19

# Memantau proses build hingga selesai
RUN_ID=$(gh run list --workflow=build-podman-release.yml --limit 1 --json databaseId --jq '.[0].databaseId')
gh run watch "$RUN_ID" --exit-status

# Verifikasi 6 aset rilis sudah terbit
gh release view v1.0.19
```

> **Tip Operasional (Maintenance Mode)**: Sebelum melakukan upgrade mayor pada jam sibuk, **Super Admin** dapat mengaktifkan **Mode Pemeliharaan** di `/super-admin/security` agar pengunjung publik menerima halaman `503 Service Unavailable` (`Retry-After: 300`) sementara `/api/health` dan akses Super Admin tetap berjalan normal. Nonaktifkan kembali setelah verifikasi pasca-upgrade selesai.

---

## 2. Upgrade Otomatis Tanpa Mengetik Versi (Direkomendasikan)

### Cara A — Menggunakan Podman Auto-Update (Bawaan Quadlet)

Jika unit Quadlet Anda memakai `:latest` dan `AutoUpdate=registry`:

```bash
sudo podman auto-update
```

Untuk mengaktifkan pembaruan terjadwal otomatis harian:

```bash
sudo systemctl enable --now podman-auto-update.timer
```

### Cara B — Menggunakan `update-from-release.sh` (Dengan Auto-Rollback)

Skrip `update-from-release.sh` dapat dijalankan **tanpa argumen sama sekali** — skrip mendeteksi nama repositori `ghcr.io/owner/repo` dari unit Quadlet aktif dan otomatis menarik `:latest`:

```bash
sudo ./update-from-release.sh
```

Atau sebutkan repositori secara eksplisit:

```bash
sudo ./update-from-release.sh OWNER/REPO
```

### Cara C — Kunci Otomatis ke Tag SemVer Terbaru (`--resolve-latest`)

Menarik rilis terbaru sekaligus mengunci baris `Image=` pada file Quadlet ke nomor tag SemVer terbaru (mis. `v1.0.19`) via GitHub API:

```bash
sudo ./update-from-release.sh --resolve-latest OWNER/REPO
```

---

## 3. Upgrade ke Versi Tertentu (Pinned SemVer)

```bash
sudo ./update-from-release.sh v1.0.19 OWNER/REPO
```

---

## 4. Upgrade Offline (Via Arsip `.oci.tar.gz`)

Unduh aset dari mesin yang memiliki akses internet (mis. `gh release download v1.0.19 -D ./release-v1.0.19`), salin arsip `.oci.tar.gz` dan `.sha256` ke folder yang sama di server, lalu jalankan:

```bash
sudo ./update-from-release.sh --offline ./transport-reservation-v1.0.19.oci.tar.gz
```

---

## 5. Migrasi Database Otomatis & Pengaman Skrip Upgrade

- **Migrasi Aditif Idempoten**: Seluruh 6 migrasi PostgreSQL (`001_init.sql` hingga `006_super_admin_role.sql`, termasuk penambahan peran `super_admin` dan siklus Live Chat CS) dijalankan otomatis saat startup ketika `RUN_MIGRATIONS_ON_START=true`, dilindungi `pg_advisory_xact_lock` dan verifikasi checksum SHA-256. Anda juga dapat menjalankannya secara eksplisit via:
  ```bash
  sudo podman exec -it transport-reservation node tools/migrate.mjs
  ```
- **Alur Pengaman `update-from-release.sh`**:
  1. Mencadangkan `/etc/containers/systemd/transport-reservation.container` dan `/etc/transport-reservation/app.env` dengan stempel waktu.
  2. Memverifikasi checksum SHA-256 (mode offline) atau menarik image terbaru dari GHCR (mode online).
  3. Memperbarui baris `Image=` pada file Quadlet, menjalankan `systemctl daemon-reload` dan `systemctl restart transport-reservation`.
  4. Memeriksa `GET /api/health` hingga 60 detik. Jika gagal, skrip **otomatis mengembalikan** file Quadlet sebelumnya dan me-restart layanan.

---

## 6. Rollback Manual

Jika perlu kembali ke versi sebelumnya kapan saja:

```bash
ls -lt /etc/containers/systemd/transport-reservation.container.bak.*
sudo cp -a /etc/containers/systemd/transport-reservation.container.bak.<TIMESTAMP> \
  /etc/containers/systemd/transport-reservation.container
sudo systemctl daemon-reload
sudo systemctl restart transport-reservation
curl -sS http://127.0.0.1:3000/api/health
```

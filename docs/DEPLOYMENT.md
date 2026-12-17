# Panduan Deployment & Build Podman Release (`DEPLOYMENT.md`)

Panduan ini disusun langkah demi langkah untuk membangun rilis OCI menggunakan **GitHub Actions (`Build Podman Release`) + GitHub CLI (`gh`)** atau Podman lokal, lalu memasang **Nusalaju — Transport Reservation (`v1.0.19`)** pada server **AlmaLinux 9.9 Minimal** (`pg-app-01`, contoh IP `192.168.130.35`, port `3000`) yang terhubung ke klaster **PostgreSQL 18 Patroni HA + PgBouncer + Keepalived VIP** (`192.168.130.30:6432`).

> **Catatan untuk server PostgreSQL tunggal (non-Patroni)**: Anda tetap dapat mengikuti panduan yang sama dengan memakai template `deploy/podman/.env.universal.example` pada Langkah 4.

---

## 1. Build Podman Release via GitHub Actions & GitHub CLI (`gh`)

Workflow `.github/workflows/build-podman-release.yml` otomatis menjalankan seluruh gerbang kualitas (`license:check`, `i18n:check`, `check`, `test`, `build`, `build:tools`), membangun image OCI multi-stage dengan Podman, mendorong tag **`:vX.Y.Z`** dan **`:latest`** ke GitHub Container Registry (`ghcr.io/<owner>/<repo>`), lalu menerbitkan **6 aset rilis** ke GitHub Releases:

1. `transport-reservation-<version>.oci.tar.gz` — Arsip image OCI siap `podman load` (instalasi offline).
2. `transport-reservation-<version>.oci.tar.gz.sha256` — Checksum SHA-256 arsip OCI.
3. `transport-reservation.container` — Unit Podman Quadlet (otomatis terisi `Image=ghcr.io/<owner>/<repo>:latest` + `AutoUpdate=registry`).
4. `.env.patroni-ha.example` — Template variabel lingkungan Patroni HA + PgBouncer.
5. `.env.universal.example` — Template variabel lingkungan PostgreSQL tunggal.
6. `update-from-release.sh` — Skrip upgrade aman dengan pencadangan & *auto-rollback*.

### Prasyarat GitHub CLI (`gh`)

Pastikan `gh` sudah terpasang dan terautentikasi ke akun GitHub Anda dengan izin menulis repositori & Actions:

```bash
gh auth status
gh workflow list
```

Pastikan pada pengaturan repositori GitHub (**Settings → Actions → General → Workflow permissions**), *Read and write permissions* aktif agar workflow dapat mengunggah image ke GHCR (`packages: write`) dan membuat GitHub Release (`contents: write`).

### Cara A — Menjalankan Workflow Manual via `gh workflow run` (Direkomendasikan)

1. **Otomatis memakai versi dari `package.json`** (misalnya `1.0.19` → otomatis menjadi tag `v1.0.19`):

```bash
gh workflow run build-podman-release.yml --ref main
```

2. **Menentukan tag SemVer secara eksplisit** melalui input `version` (wajib berawalan `v`, format `^v[0-9]+\.[0-9]+\.[0-9]+`):

```bash
gh workflow run build-podman-release.yml --ref main -f version=v1.0.19
```

3. **Memantau proses build secara langsung di terminal**:

```bash
# Melihat 5 eksekusi terakhir
gh run list --workflow=build-podman-release.yml --limit 5

# Memantau run terbaru secara real-time hingga selesai (keluar dengan exit code status run)
RUN_ID=$(gh run list --workflow=build-podman-release.yml --limit 1 --json databaseId --jq '.[0].databaseId')
gh run watch "$RUN_ID" --exit-status
```

4. **Memeriksa log jika terjadi kegagalan**:

```bash
gh run view "$RUN_ID" --log-failed
```

5. **Memverifikasi & mengunduh 6 aset GitHub Release setelah selesai**:

```bash
gh release list --limit 5
gh release view v1.0.19

# Unduh seluruh aset rilis v1.0.19 ke folder lokal
gh release download v1.0.19 -D ./release-v1.0.19
ls -la ./release-v1.0.19
```

### Cara B — Trigger Otomatis via Git Tag (`v*`)

Workflow `Build Podman Release` juga otomatis berjalan setiap kali tag SemVer baru didorong ke GitHub:

```bash
git tag -a v1.0.19 -m "Release v1.0.19"
git push origin v1.0.19
```

### Cara C — Build Image OCI & Arsip `.oci.tar.gz` Secara Lokal dengan Podman

Jika Anda ingin membangun image langsung di mesin lokal/server tanpa GitHub Actions:

```bash
podman build --format docker \
  --build-arg APP_VERSION=v1.0.19 \
  -f deploy/podman/Containerfile \
  -t localhost/transport-reservation:v1.0.19 \
  -t localhost/transport-reservation:latest \
  .

# Opsional: ekspor arsip OCI terkompresi + checksum SHA-256 untuk server offline
podman save --format oci-archive localhost/transport-reservation:v1.0.19 \
  | gzip -9 > transport-reservation-v1.0.19.oci.tar.gz
sha256sum transport-reservation-v1.0.19.oci.tar.gz > transport-reservation-v1.0.19.oci.tar.gz.sha256
```

---

## 2. Siapkan Server (`pg-app-01`)

Pasang Podman dan buka port `3000` di firewall (tetap aman berdampingan dengan Zabbix di port `8080`):

```bash
sudo dnf install -y podman curl
sudo firewall-cmd --permanent --add-port=3000/tcp
sudo firewall-cmd --reload
```

Pastikan server aplikasi dapat menghubungi VIP PgBouncer (port `6432`):

```bash
timeout 3 bash -c '</dev/tcp/192.168.130.30/6432' && echo "VIP PgBouncer OK"
```

---

## 3. Buat Direktori Konfigurasi & Penyimpanan Bukti Bayar

Kontainer berjalan sebagai user non-root `node` (UID `1000`, GID `1000`) dan menyimpan foto bukti pembayaran WebP di `/app/data/payment-proofs`:

```bash
sudo mkdir -p /etc/transport-reservation /var/lib/transport-reservation/data/payment-proofs
sudo chown -R 1000:1000 /var/lib/transport-reservation/data
```

---

## 4. Pasang File Konfigurasi (`app.env`)

Salin template Patroni HA (atau `.env.universal.example` untuk PostgreSQL tunggal):

```bash
sudo cp deploy/podman/.env.patroni-ha.example /etc/transport-reservation/app.env
sudo chmod 600 /etc/transport-reservation/app.env
```

Buat kunci sesi acak (`SESSION_SECRET`) sepanjang 64 karakter hex, lalu sesuaikan `/etc/transport-reservation/app.env`:

```bash
openssl rand -hex 32
sudo vi /etc/transport-reservation/app.env
```

Pastikan variabel utama berikut sudah tepat:
- `DATA_SOURCE=postgres`
- `DATABASE_URL=postgres://pgbouncer_admin:PASSWORD@192.168.130.30:6432/app_db`
- `DATABASE_URL_RO=postgres://pgbouncer_admin:PASSWORD@192.168.130.30:6432/app_db_ro`
- `DB_PREPARE=false` (**wajib `false`** saat memakai PgBouncer `pool_mode = transaction`)
- `ORIGIN=http://192.168.130.35:3000` (ubah ke `https://domain-anda` jika di balik reverse proxy TLS)

---

## 5. Pasang Layanan Podman Quadlet (Pilih Salah Satu Opsi)

### Opsi A — Otomatis Versi Terbaru (`:latest` + Podman Auto-Update) — Direkomendasikan

Ganti `owner/repo` dengan nama repositori GitHub Anda (huruf kecil):

```bash
sudo cp deploy/podman/transport-reservation.container /etc/containers/systemd/transport-reservation.container
sudo sed -i 's|ghcr.io/owner/repo:latest|ghcr.io/owner/repo-anda:latest|g' /etc/containers/systemd/transport-reservation.container
sudo systemctl daemon-reload
sudo systemctl start transport-reservation
```

*(Opsional)* Aktifkan timer otomatis bawaan Podman agar server memeriksa pembaruan image GHCR setiap hari:

```bash
sudo systemctl enable --now podman-auto-update.timer
```

> **Tip**: Jika Anda mengunduh `transport-reservation.container` langsung dari aset **GitHub Releases** (`gh release download v1.0.19`), baris `Image=` sudah otomatis terisi `ghcr.io/<owner>/<repo>:latest` tanpa perlu `sed`.

### Opsi B — Mengunci ke Versi Tertentu (Pinned SemVer)

```bash
sudo cp deploy/podman/transport-reservation.container /etc/containers/systemd/transport-reservation.container
sudo sed -i 's|ghcr.io/owner/repo:latest|ghcr.io/owner/repo-anda:v1.0.19|g' /etc/containers/systemd/transport-reservation.container
sudo systemctl daemon-reload
sudo systemctl start transport-reservation
```

### Opsi C — Pemasangan Offline (Tanpa Internet di Server)

Salin aset `.oci.tar.gz`, `.sha256`, dan `transport-reservation.container` ke server, lalu verifikasi dan muat:

```bash
sha256sum -c transport-reservation-v1.0.19.oci.tar.gz.sha256
sudo podman load -i transport-reservation-v1.0.19.oci.tar.gz
sudo cp transport-reservation.container /etc/containers/systemd/transport-reservation.container
# Sesuaikan Image= pada file Quadlet agar cocok dengan nama image hasil output podman load
sudo systemctl daemon-reload
sudo systemctl start transport-reservation
```

---

## 6. Cek Kesehatan Layanan & Bootstrap Akun Super Admin / Admin

Saat pertama kali menyala dengan `RUN_MIGRATIONS_ON_START=true`, aplikasi otomatis menjalankan seluruh 6 migrasi idempoten (`001_init.sql` hingga `006_super_admin_role.sql`) secara aman menggunakan *advisory lock* PostgreSQL.

Verifikasi kesehatan layanan:

```bash
curl -sS http://127.0.0.1:3000/api/health
```

Respons publik yang sehat akan menampilkan `"ok":true` beserta `"version":"v1.0.19"` (detail IP node internal Patroni disembunyikan dari publik dan hanya tampil bagi sesi `admin`/`super_admin`).

Buat akun **Super Admin** pertama (untuk konsol akar sistem `/super-admin/*`) dan akun **Admin Operasional** (untuk `/admin/*`) secara interaktif dari dalam kontainer (kata sandi selalu diminta secara tersembunyi, tidak pernah lewat argumen CLI):

```bash
# 1. Buat akun Super Admin pertama
sudo podman exec -it transport-reservation node tools/create-admin.mjs --role super_admin

# 2. (Opsional) Buat akun Admin operasional pertama
sudo podman exec -it transport-reservation node tools/create-admin.mjs --role admin
```

Setelah akun dibuat:
1. Masuk sebagai **Super Admin** di `http://<IP-SERVER>:3000/login` → otomatis diarahkan ke `/super-admin` untuk memverifikasi status database (`pg_stat_activity` & Live Probe di `/super-admin/database`), keamanan/Maintenance Mode (`/super-admin/security`), serta trafik live (`/super-admin/traffic`).
2. Masuk sebagai **Admin** untuk mengisi rekening bank operator di `/admin/settings` dan memeriksa status Primary/Replica di `/admin/cluster-health`.

# Panduan Deployment & Build Podman Release (`DEPLOYMENT.md`)

Panduan ini disusun secara berurutan dari nol (**tanpa perlu `git clone` di server**) untuk membangun rilis OCI **Nusalaju (`v1.0.25`)** via **GitHub Actions (`Build Podman Release`) + GitHub CLI (`gh`)**, lalu memasangnya di server **AlmaLinux 9.9 Minimal** (`pg-app-01`, contoh IP `192.168.130.35`, port `3000`) yang terhubung ke klaster **PostgreSQL 18 Patroni HA + PgBouncer + Keepalived VIP** (`192.168.130.30:6432`) maupun server PostgreSQL tunggal.

> **Penting — Perhatikan Lokasi Eksekusi Perintah**:
> - **`[LAPTOP DEV]`** → dijalankan di komputer pengembang yang memiliki repositori Git & GitHub CLI (`gh`).
> - **`[SERVER pg-app-01]`** → dijalankan di server Linux produksi AlmaLinux 9.9 tempat aplikasi akan berjalan.

---

## Ringkasan Jalur Deployment

| Jalur | Cocok Untuk | Butuh `git clone` di Server? | Butuh Login GHCR? |
| --- | --- | --- | --- |
| **Opsi 5A — Online GHCR `:latest` + Auto-Update** *(Direkomendasikan)* | Server punya internet & ingin pembaruan otomatis | **Tidak** | Tidak (jika package GHCR *Public*); Ya jika *Private* |
| **Opsi 5B — Online GHCR Pinned SemVer (`:v1.0.25`)** | Server punya internet & ingin mengunci versi persis | **Tidak** | Tidak (jika *Public*); Ya jika *Private* |
| **Opsi 5C — Arsip `.oci.tar.gz` (Offline / Air-Gapped)** | Server tanpa internet atau tanpa login GHCR | **Tidak** | **Tidak** |
| **Bagian 3 — Build Lokal dari Source Code** | Membangun image langsung tanpa GitHub Actions | Ya | **Tidak** |

---

## Bagian 1 `[LAPTOP DEV]` — Menerbitkan Rilis Podman via GitHub Actions & `gh` CLI

Workflow `.github/workflows/build-podman-release.yml` otomatis menjalankan seluruh gerbang kualitas (`license:check`, `i18n:check`, `check`, `test`, `build`, `build:tools`), membangun image OCI multi-stage dengan Podman, mendorong tag **`:vX.Y.Z`** dan **`:latest`** ke GitHub Container Registry (`ghcr.io/<owner>/<repo>`), mengekstrak catatan rilis dari `CHANGELOG.md`, dan menerbitkan **6 aset rilis** ke GitHub Releases:

1. `nusalaju-<version>.oci.tar.gz` — Arsip image OCI siap `podman load` (instalasi offline/tanpa GHCR).
2. `nusalaju-<version>.oci.tar.gz.sha256` — Checksum SHA-256 arsip OCI.
3. `nusalaju.container` — Unit Podman Quadlet (baris `Image=` sudah otomatis terisi `ghcr.io/<owner>/<repo>:latest` oleh CI).
4. `env.patroni-ha.example` — Template variabel lingkungan Patroni HA + PgBouncer.
5. `env.universal.example` — Template variabel lingkungan PostgreSQL tunggal (non-Patroni).
6. `update-from-release.sh` — Skrip upgrade aman dengan *backup* & *auto-rollback*.

### Prasyarat di GitHub & Laptop Dev

1. Pastikan `gh` sudah terautentikasi:
   ```bash
   gh auth status
   gh workflow list
   ```
2. Di halaman repositori GitHub: buka **Settings → Actions → General → Workflow permissions** dan aktifkan **Read and write permissions** (dibutuhkan untuk `packages: write` ke GHCR dan `contents: write` ke GitHub Releases).
3. *(Penting untuk GHCR)* Setelah rilis pertama selesai, cek tab **Packages** pada profil/organisasi GitHub Anda → pilih package repositori → **Package settings → Change visibility** ke **Public** agar server dapat menarik image tanpa login. Jika ingin tetap **Private**, siapkan *Personal Access Token (classic)* dengan scope `read:packages` untuk Langkah 5A/5B.

### Cara 1 — Memicu Build Manual via `gh workflow run` (Direkomendasikan)

```bash
# 1. Memicu workflow (memakai versi dari package.json, atau tentukan -f version=v1.0.25)
gh workflow run build-podman-release.yml --ref main -f version=v1.0.25

# 2. Memantau build secara real-time hingga selesai
RUN_ID=$(gh run list --workflow=build-podman-release.yml --limit 1 --json databaseId --jq '.[0].databaseId')
gh run watch "$RUN_ID" --exit-status

# 3. Jika gagal, lihat log detailnya
gh run view "$RUN_ID" --log-failed

# 4. Pastikan 6 aset rilis & catatan changelog sudah terbit
gh release view v1.0.25
```

### Cara 2 — Memicu Build Otomatis via Git Tag (`v*`)

```bash
git tag -a v1.0.25 -m "Release v1.0.25"
git push origin v1.0.25
```

---

## Bagian 2 `[SERVER pg-app-01]` — Instalasi Baru (Fresh Install) Langkah 1 → 7

Jalankan seluruh langkah berikut **secara berurutan** di server AlmaLinux 9.9 (`pg-app-01`). Anda **tidak perlu** melakukan `git clone` di server.

### Langkah 1 — Pasang Podman, Buka Firewall Port `3000`, & Uji Koneksi Database

```bash
sudo dnf install -y podman curl
sudo firewall-cmd --permanent --add-port=3000/tcp
sudo firewall-cmd --reload
```

Pastikan database **`nusalaju_db`** sudah tersedia di PostgreSQL 18 Primary (serta dipetakan sebagai `nusalaju_db` dan `nusalaju_db_ro` pada `[databases]` di `pgbouncer.ini`), lalu uji konektivitas dari `pg-app-01`:

```bash
timeout 3 bash -c '</dev/tcp/192.168.130.30/6432' && echo "VIP PgBouncer OK"
```

> **Prasyarat Database `nusalaju_db` (Di Node PostgreSQL Primary & PgBouncer)**:
> - **Instalasi baru**: Jalankan `CREATE DATABASE nusalaju_db;` di Primary PostgreSQL, lalu daftarkan entri `nusalaju_db` (Primary RW) dan `nusalaju_db_ro` (Replica RO) di `/etc/pgbouncer/pgbouncer.ini` diikuti `RELOAD;`.
> - **Migrasi dari nama lama `app_db`**: Hentikan `nusalaju`, jalankan `ALTER DATABASE app_db RENAME TO nusalaju_db;` di Primary, perbarui `pgbouncer.ini` + `RELOAD;`, lalu ubah `DATABASE_URL` / `DATABASE_URL_RO` di `/etc/nusalaju/app.env`.

### Langkah 2 — Unduh Aset Rilis Langsung dari GitHub Releases (Online)

Tetapkan nama repositori GitHub Anda (huruf kecil) dan versi rilis sekali saja pada sesi terminal ini, lalu unduh berkas konfigurasi & unit Quadlet ke `/tmp/nusalaju-release`:

```bash
export GH_REPO="owner/repo"   # GANTI dengan owner/repo GitHub Anda (contoh: itkilhamrp/nusalaju)
export APP_VER="v1.0.25"

mkdir -p /tmp/nusalaju-release
cd /tmp/nusalaju-release

# Unduh unit Quadlet, template env, dan skrip upgrade dari GitHub Releases
curl -fsSLO "https://github.com/${GH_REPO}/releases/download/${APP_VER}/nusalaju.container"
curl -fsSLO "https://github.com/${GH_REPO}/releases/download/${APP_VER}/env.patroni-ha.example"
curl -fsSLO "https://github.com/${GH_REPO}/releases/download/${APP_VER}/env.universal.example"
curl -fsSLO "https://github.com/${GH_REPO}/releases/download/${APP_VER}/update-from-release.sh"

ls -la /tmp/nusalaju-release
```

> **Jika repositori GitHub Anda bersifat *Private*** (perintah `curl` di atas mengembalikan error `404`):
> Unduh seluruh 6 aset dari `[LAPTOP DEV]` lalu salin ke server dengan `scp`:
> ```bash
> # Jalankan di [LAPTOP DEV]:
> gh release download v1.0.25 -D ./release-v1.0.25
> scp -r ./release-v1.0.25/* root@192.168.130.35:/tmp/nusalaju-release/
> ```
> Setelah file masuk ke `/tmp/nusalaju-release` di server, lanjutkan ke Langkah 3 seperti biasa.

### Langkah 3 — Buat Direktori Konfigurasi & Penyimpanan Bukti Pembayaran

Kontainer berjalan sebagai user non-root `node` (UID `1000`, GID `1000`) dan menyimpan bukti transfer WebP di `/app/data/payment-proofs`:

```bash
sudo mkdir -p /etc/nusalaju /var/lib/nusalaju/data/payment-proofs
sudo chown -R 1000:1000 /var/lib/nusalaju/data
```

### Langkah 4 — Pasang & Isi Konfigurasi `/etc/nusalaju/app.env`

Salin template yang sudah diunduh di `/tmp/nusalaju-release/` (pilih `env.patroni-ha.example` untuk Patroni HA + PgBouncer, atau `env.universal.example` untuk PostgreSQL tunggal):

```bash
sudo cp /tmp/nusalaju-release/env.patroni-ha.example /etc/nusalaju/app.env
sudo chmod 600 /etc/nusalaju/app.env
```

Buat kunci acak 64 karakter hex untuk `SESSION_SECRET`, lalu sunting `/etc/nusalaju/app.env`:

```bash
openssl rand -hex 32
sudo vi /etc/nusalaju/app.env
```

Pastikan variabel berikut sudah terisi benar sebelum menyimpan:
- `DATA_SOURCE=postgres`
- `DATABASE_URL=postgres://pgbouncer_admin:PASSWORD@192.168.130.30:6432/nusalaju_db`
- `DATABASE_URL_RO=postgres://pgbouncer_admin:PASSWORD@192.168.130.30:6432/nusalaju_db_ro` *(kosongkan jika PostgreSQL tunggal)*
- `DB_PREPARE=false` (**wajib `false`** saat memakai PgBouncer `pool_mode = transaction`)
- `SESSION_SECRET=<tempel-hasil-openssl-rand-hex-32>`
- `ORIGIN=http://192.168.130.35:3000` *(ubah ke `https://domain-anda` jika di balik reverse proxy TLS)*

### Langkah 5 — Siapkan Image OCI & Pasang Unit Podman Quadlet (Pilih 1 Opsi)

#### Opsi 5A — Online dari GHCR (`:latest` + Auto-Update) — Direkomendasikan

File `nusalaju.container` dari GitHub Releases **sudah otomatis berisi** `Image=ghcr.io/<owner>/<repo>:latest` dari CI, sehingga Anda tidak perlu mengeditnya dengan `sed`.

```bash
# 1. Pasang file unit Quadlet ke direktori systemd Podman
sudo cp /tmp/nusalaju-release/nusalaju.container /etc/containers/systemd/nusalaju.container

# 2. Verifikasi baris Image= sudah menunjuk ke repositori Anda yang benar
grep '^Image=' /etc/containers/systemd/nusalaju.container

# 3. (Hanya jika package GHCR Private) Login ke GHCR dengan PAT ber-scope read:packages
# echo "<GITHUB_PAT>" | sudo podman login ghcr.io -u "<GITHUB_USERNAME>" --password-stdin

# 4. Tarik image lebih dulu agar progres unduhan terlihat jelas & tidak terkena TimeoutStartSec
sudo podman pull "$(awk -F= '/^Image=/ {print $2}' /etc/containers/systemd/nusalaju.container)"

# 5. Muat ulang generator systemd Quadlet, verifikasi unit terbentuk, lalu jalankan layanan
sudo systemctl daemon-reload
sudo systemctl cat nusalaju | head -n 20
sudo systemctl start nusalaju
```

*(Opsional)* Aktifkan timer otomatis bawaan Podman untuk memeriksa pembaruan image harian:

```bash
sudo systemctl enable --now podman-auto-update.timer
```

#### Opsi 5B — Online dari GHCR Terkunci ke Versi Tertentu (Pinned SemVer `v1.0.25`)

```bash
sudo cp /tmp/nusalaju-release/nusalaju.container /etc/containers/systemd/nusalaju.container
sudo sed -i "s|:latest$|:${APP_VER}|" /etc/containers/systemd/nusalaju.container
grep '^Image=' /etc/containers/systemd/nusalaju.container

# (Jika GHCR Private: jalankan sudo podman login ghcr.io terlebih dahulu)
sudo podman pull "$(awk -F= '/^Image=/ {print $2}' /etc/containers/systemd/nusalaju.container)"

sudo systemctl daemon-reload
sudo systemctl cat nusalaju | head -n 20
sudo systemctl start nusalaju
```

#### Opsi 5C — Instalasi dari Arsip `.oci.tar.gz` (Offline / Tanpa Login GHCR)

Jika server tidak memakai GHCR (offline atau tanpa token GHCR), unduh juga arsip `.oci.tar.gz` + `.sha256` (via `curl` jika repo publik, atau `scp` dari laptop):

```bash
cd /tmp/nusalaju-release

# (Lewati 2 baris curl ini jika file sudah dikirim via scp dari laptop)
curl -fsSLO "https://github.com/${GH_REPO}/releases/download/${APP_VER}/nusalaju-${APP_VER}.oci.tar.gz"
curl -fsSLO "https://github.com/${GH_REPO}/releases/download/${APP_VER}/nusalaju-${APP_VER}.oci.tar.gz.sha256"

# 1. Verifikasi integritas checksum SHA-256
sha256sum -c "nusalaju-${APP_VER}.oci.tar.gz.sha256"

# 2. Muat image OCI ke penyimpanan lokal Podman dan tangkap nama tag image-nya
LOADED_IMG=$(sudo podman load -i "nusalaju-${APP_VER}.oci.tar.gz" | awk '/Loaded image:/ {print $3}' | tail -n1)
echo "Image termuat: ${LOADED_IMG}"

# 3. Pasang Quadlet, arahkan Image= ke image lokal yang baru dimuat, dan nonaktifkan AutoUpdate registry
sudo cp /tmp/nusalaju-release/nusalaju.container /etc/containers/systemd/nusalaju.container
sudo sed -i "s|^Image=.*|Image=${LOADED_IMG}|" /etc/containers/systemd/nusalaju.container
sudo sed -i '/^AutoUpdate=registry$/d' /etc/containers/systemd/nusalaju.container
grep '^Image=' /etc/containers/systemd/nusalaju.container

# 4. Muat ulang systemd Quadlet dan jalankan layanan
sudo systemctl daemon-reload
sudo systemctl cat nusalaju | head -n 20
sudo systemctl start nusalaju
```

> **Catatan Penting Podman Quadlet (`systemctl enable`)**:
> Anda **tidak perlu** (dan tidak bisa) menjalankan `sudo systemctl enable nusalaju`. Pada Podman Quadlet, unit layanan dibuat secara dinamis oleh *systemd generator* setiap boot dari bagian `[Install] WantedBy=multi-user.target`, sehingga layanan **sudah otomatis menyala saat server reboot** segera setelah `systemctl daemon-reload`.

### Langkah 6 — Verifikasi Status Layanan & Endpoint Kesehatan

```bash
sudo systemctl status nusalaju --no-pager
sudo podman ps --filter name=nusalaju
curl -sS http://127.0.0.1:3000/api/health
```

Saat pertama kali menyala dengan `RUN_MIGRATIONS_ON_START=true`, aplikasi otomatis menjalankan 6 migrasi PostgreSQL idempoten (`001_init.sql` hingga `006_super_admin_role.sql`) dengan *advisory lock*. Respons sehat akan menampilkan `"ok":true`, `"schemaReady":true`, dan `"version":"v1.0.25"`. Jika Anda mengatur `RUN_MIGRATIONS_ON_START=false`, jalankan migrasi manual terlebih dahulu via `sudo podman exec -it nusalaju node tools/migrate.mjs`.

Jika layanan belum menyala, periksa log langsung dengan:

```bash
sudo journalctl -u nusalaju -n 50 --no-pager
```

### Langkah 7 — Bootstrap Akun Super Admin, Pasang Skrip Upgrade, & Bersih-Bersih

Buat akun **Super Admin** pertama (untuk konsol akar sistem `/super-admin/*`) dan opsional akun **Admin Operasional** (`/admin/*`) secara interaktif dari dalam kontainer (kata sandi diminta tersembunyi, tidak pernah lewat argumen CLI):

```bash
# 1. Buat akun Super Admin pertama
sudo podman exec -it nusalaju node tools/create-admin.mjs --role super_admin

# 2. (Opsional) Buat akun Admin operasional pertama
sudo podman exec -it nusalaju node tools/create-admin.mjs --role admin
```

Pasang skrip upgrade resmi ke `/usr/local/sbin/nusalaju-update` agar pembaruan versi berikutnya cukup satu perintah (`sudo nusalaju-update`), lalu bersihkan folder sementara:

```bash
sudo install -m 0755 /tmp/nusalaju-release/update-from-release.sh /usr/local/sbin/nusalaju-update
rm -rf /tmp/nusalaju-release
```

Langkah awal di browser setelah akun dibuat:
1. Buka `http://<IP-SERVER>:3000/login` dan masuk sebagai **Super Admin** → verifikasi kesehatan database (`pg_stat_activity` & Live Probe di `/super-admin/database`), Mode Pemeliharaan & keamanan (`/super-admin/security`), serta trafik live (`/super-admin/traffic`).
2. Masuk sebagai **Admin** untuk mengisi rekening bank operator di `/admin/settings` dan memeriksa status Primary/Replica di `/admin/cluster-health`.

### Langkah 8 (Opsional) — Publikasikan Website Online HTTPS dengan Cloudflare Tunnel

Setelah aplikasi berjalan normal di `http://127.0.0.1:3000`, Anda dapat membuatnya online secara aman via HTTPS tanpa membuka port router publik dengan mengikuti panduan lengkap langkah-demi-langkah di **[docs/CLOUDFLARE-TUNNEL.md](CLOUDFLARE-TUNNEL.md)**.

---

## Bagian 3 — Alternatif Build Lokal dari Source Code (Tanpa GitHub Actions)

Jika Anda ingin membangun image OCI langsung dari source code (misalnya di mesin lokal atau server build internal):

```bash
podman build --format docker \
  --build-arg APP_VERSION=v1.0.25 \
  -f deploy/podman/Containerfile \
  -t localhost/nusalaju:v1.0.25 \
  -t localhost/nusalaju:latest \
  .

# Opsional: ekspor arsip OCI terkompresi + checksum SHA-256 untuk server offline (Opsi 5C)
podman save --format oci-archive localhost/nusalaju:v1.0.25 \
  | gzip -9 > nusalaju-v1.0.25.oci.tar.gz
sha256sum nusalaju-v1.0.25.oci.tar.gz > nusalaju-v1.0.25.oci.tar.gz.sha256
```

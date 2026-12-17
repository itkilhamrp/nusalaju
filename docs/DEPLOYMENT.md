# Panduan Deployment (AlmaLinux 9.9 + Patroni HA + Podman Quadlet)

Panduan ini disusun langkah demi langkah untuk memasang **Transport Reservation** pada server **AlmaLinux 9.9 Minimal** (`pg-app-01`, contoh IP `192.168.130.35`, port `3000`) yang terhubung ke klaster **PostgreSQL 18 Patroni HA + PgBouncer + Keepalived VIP** (`192.168.130.30:6432`).

> **Catatan untuk server PostgreSQL biasa (non-Patroni)**: Anda tetap bisa mengikuti panduan yang sama dengan memakai file template `.env.universal.example` pada Langkah 3.

## 1. Siapkan Server (`pg-app-01`)

Pasang Podman dan buka port `3000` di firewall:

```bash
sudo dnf install -y podman curl
sudo firewall-cmd --permanent --add-port=3000/tcp
sudo firewall-cmd --reload
```

Pastikan server bisa menghubungi VIP PgBouncer (port `6432`):

```bash
timeout 3 bash -c '</dev/tcp/192.168.130.30/6432' && echo "VIP PgBouncer OK"
```

## 2. Buat Folder Konfigurasi & Penyimpanan Bukti Bayar

```bash
sudo mkdir -p /etc/transport-reservation /var/lib/transport-reservation/data/payment-proofs
sudo chown -R 1000:1000 /var/lib/transport-reservation/data
```

## 3. Pasang File Konfigurasi (`app.env`)

Salin template Patroni HA (atau `.env.universal.example` untuk PostgreSQL tunggal):

```bash
sudo cp deploy/podman/.env.patroni-ha.example /etc/transport-reservation/app.env
sudo chmod 600 /etc/transport-reservation/app.env
```

Buat kunci sesi acak (`SESSION_SECRET`) sepanjang 64 karakter hex, lalu masukkan ke `/etc/transport-reservation/app.env`:

```bash
openssl rand -hex 32
sudo vi /etc/transport-reservation/app.env
```

Pastikan nilai utama ini sudah sesuai dengan lingkungan Anda:
- `DATA_SOURCE=postgres`
- `DATABASE_URL=postgres://pgbouncer_admin:12345678@192.168.130.30:6432/app_db`
- `DATABASE_URL_RO=postgres://pgbouncer_admin:12345678@192.168.130.30:6432/app_db_ro`
- `DB_PREPARE=false` (**wajib `false`** saat memakai PgBouncer transaction pooling)
- `ORIGIN=http://192.168.130.35:3000` (ubah ke `https://domain-anda` jika di balik reverse proxy HTTPS)

## 4. Pasang Aplikasi (Pilih Salah Satu Cara)

Anda bisa memilih **3 cara pemasangan** sesuai kebutuhan operasional:

### Opsi A — Otomatis Versi Terbaru (`:latest` + Podman Auto-Update) — Direkomendasikan

Dengan cara ini, Anda **tidak perlu mengetik atau menghafal nomor versi** (`v1.0.x`). Podman akan otomatis menarik rilis terbaru dari GitHub Container Registry (GHCR).

Ganti `owner/repo` dengan nama repositori GitHub Anda (huruf kecil, contoh: `myorg/transport-reservation`):

```bash
sudo cp deploy/podman/transport-reservation.container /etc/containers/systemd/transport-reservation.container
sudo sed -i 's|ghcr.io/owner/repo:latest|ghcr.io/owner/repo-anda:latest|g' /etc/containers/systemd/transport-reservation.container
sudo systemctl daemon-reload
sudo systemctl start transport-reservation
```

*(Opsional)* Aktifkan timer otomatis bawaan Podman agar server memeriksa dan memperbarui aplikasi ke rilis terbaru secara otomatis setiap hari:

```bash
sudo systemctl enable --now podman-auto-update.timer
```

> **Tip**: Jika Anda mengunduh `transport-reservation.container` langsung dari halaman **GitHub Releases**, baris `Image=` sudah otomatis terisi `ghcr.io/<repo-anda>:latest` sehingga cukup disalin tanpa perlu perintah `sed`.

### Opsi B — Mengunci ke Versi Tertentu (Pinned SemVer)

Cocok untuk lingkungan produksi yang menginginkan kontrol perubahan ketat per versi (tidak ikut `:latest`). Cukup ganti `:latest` dengan tag versi tertentu, misalnya `:v1.0.7`:

```bash
sudo cp deploy/podman/transport-reservation.container /etc/containers/systemd/transport-reservation.container
sudo sed -i 's|ghcr.io/owner/repo:latest|ghcr.io/owner/repo-anda:v1.0.7|g' /etc/containers/systemd/transport-reservation.container
sudo systemctl daemon-reload
sudo systemctl start transport-reservation
```

### Opsi C — Pemasangan Offline (Tanpa Internet di Server)

Unduh aset `.oci.tar.gz`, `.sha256`, dan `transport-reservation.container` dari GitHub Releases, salin ke server, lalu muat ke Podman:

```bash
sha256sum -c transport-reservation-v1.0.7.oci.tar.gz.sha256
sudo podman load -i transport-reservation-v1.0.7.oci.tar.gz
sudo cp transport-reservation.container /etc/containers/systemd/transport-reservation.container
# Sesuaikan Image= pada file Quadlet dengan nama image yang tampil di output podman load
sudo systemctl daemon-reload
sudo systemctl start transport-reservation
```

## 5. Cek Kesehatan Layanan & Buat Akun Admin Pertama

Pastikan aplikasi sudah menyala normal:

```bash
curl -sS http://127.0.0.1:3000/api/health
```

Respons publik yang sehat akan menampilkan status `"ok":true` beserta nomor versi aktif (IP node internal database disembunyikan dari publik dan hanya tampil untuk admin).

Buat akun admin pertama langsung dari dalam kontainer:

```bash
sudo podman exec -it transport-reservation node tools/create-admin.mjs \
  --email admin@operator.id \
  --name "Administrator Utama" \
  --phone 081234567890
```

Buka `http://192.168.130.35:3000/login`, masuk sebagai admin, lalu:
1. Isi data rekening bank operator di `/admin/settings`.
2. Periksa status Primary & Replica serta jalankan uji `health_probe` di `/admin/cluster-health`.

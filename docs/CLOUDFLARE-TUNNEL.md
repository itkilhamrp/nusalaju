# Panduan Online dengan Cloudflare Tunnel (`CLOUDFLARE-TUNNEL.md`)

Panduan ini menjelaskan **2 pilihan resmi** untuk membuat aplikasi **Nusalaju (`v1.0.26`)** di server **AlmaLinux 9.9 Minimal** (`pg-app-01`, port lokal `3000`) dapat diakses secara **online melalui HTTPS** menggunakan **Cloudflare Tunnel (`cloudflared`)**—**tanpa IP publik statis, tanpa port forwarding router, tanpa Nginx/Certbot manual, dan tanpa mengganggu layanan lokal** (Zabbix port `8080` atau klaster PostgreSQL 18 Patroni HA).

## Pilih Mode Cloudflare Tunnel yang Anda Butuhkan

| Aspek | **Opsi A — Quick Tunnel (URL Acak)** | **Opsi B — Named Tunnel (Domain Sendiri)** |
| --- | --- | --- |
| **Biaya & Akun** | **100% Gratis, Tanpa Login / Tanpa Akun Cloudflare** | **Gratis** (butuh akun Cloudflare & 1 domain) |
| **Alamat Website** | URL acak `https://<acak>.trycloudflare.com` (berubah saat restart) | Permanen, mis. `https://nusalaju.domainanda.com` |
| **Login, Booking, QR Check-in, Admin** | **Berfungsi penuh (100% HTTPS & Cookie `Secure`)** | **Berfungsi penuh (100% HTTPS & Cookie `Secure`)** |
| **Live Chat CS Real-Time (SSE)** | Tidak real-time (*edge* `trycloudflare.com` mem-buffer SSE; pesan muncul saat refresh) | **Berfungsi penuh real-time (SSE lancar)** |
| **Batas & SLA Resmi Cloudflare** | Maks. 200 *in-flight requests*, tanpa garansi SLA (ideal untuk demo, uji coba, presentasi) | Stabil untuk produksi harian & auto-reconnect |

## Prasyarat Umum (Untuk Opsi A maupun Opsi B)

1. **Aplikasi Nusalaju sudah aktif dan sehat** di `pg-app-01`:
   ```bash
   curl -fsS http://127.0.0.1:3000/api/health
   ```
   Pastikan respons menampilkan `"ok":true` dan `"schemaReady":true`.
2. **Koneksi internet keluar (*outbound*)** dari `pg-app-01` ke Cloudflare pada port **UDP/TCP `7844`** (tunnel) dan **TCP `443`** (API & pembaruan). Tidak ada port masuk (*inbound*) yang perlu dibuka ke internet.
3. **Pasang paket `cloudflared`** dari repositori RPM resmi Cloudflare di `pg-app-01`:
   ```bash
   curl -fsSL https://pkg.cloudflare.com/cloudflared.repo | sudo tee /etc/yum.repos.d/cloudflared.repo
   sudo dnf install -y cloudflared
   cloudflared --version
   ```

---

## Opsi A — Gratis Tanpa Login & Tanpa Domain (*Quick Tunnel* — URL Acak)

Gunakan opsi ini jika Anda ingin langsung mengonlinekan Nusalaju dalam **2 menit tanpa mendaftar akun Cloudflare dan tanpa membeli domain**.

### Langkah A1 — Aktifkan Mode *Dynamic Proxy Origin* di `/etc/nusalaju/app.env`

Agar login, register, dan booking via URL acak `https://*.trycloudflare.com` **bebas galat CSRF `403`** meskipun URL acak berubah setiap restart, sunting `/etc/nusalaju/app.env`:

```bash
sudo nano /etc/nusalaju/app.env
```

**Komentari baris `ORIGIN=...`** dengan tanda `#` di depannya *(PENTING: jangan biarkan `ORIGIN=` kosong tanpa `#`, karena `adapter-node` akan menolak string kosong)*, lalu aktifkan 3 variabel header proxy berikut:

```ini
# Komentari ORIGIN agar SvelteKit adapter-node otomatis mengikuti URL acak Quick Tunnel
# ORIGIN=http://192.168.130.35:3000

PROTOCOL_HEADER=x-forwarded-proto
HOST_HEADER=x-forwarded-host
ADDRESS_HEADER=cf-connecting-ip
```

Simpan file, lalu restart layanan Nusalaju:

```bash
sudo systemctl restart nusalaju
sudo systemctl status nusalaju --no-pager
```

### Langkah A2 — Jalankan Quick Tunnel (Pilih Cara Interaktif atau Background `systemd`)

#### Cara 1 — Langsung di Terminal (Paling Cepat untuk Demo/Presentasi)

```bash
cloudflared tunnel --url http://127.0.0.1:3000
```

Tunggu beberapa detik hingga muncul alamat acak seperti:

```text
Your quick Tunnel has been created! Visit it at:
https://contoh-kata-acak.trycloudflare.com
```

Buka URL tersebut di browser laptop atau ponsel (bahkan dari jaringan seluler). Tekan `Ctrl+C` kapan saja untuk menghentikan tunnel.

> **Tips Keamanan Tambahan (Opsional — `cloudflared >= 2026.9.2`)**:
> Anda bisa membatasi siapa saja yang boleh membuka URL acak tersebut menggunakan OTP email **tanpa perlu akun Cloudflare**:
> ```bash
> # Izinkan 1 email, beberapa email (dipisah koma), atau 1 domain email
> cloudflared tunnel --url http://127.0.0.1:3000 --allowed-mail 'nama@contoh.com'
> cloudflared tunnel --url http://127.0.0.1:3000 --allowed-mail '*@perusahaan.co.id'
> ```

#### Cara 2 — Berjalan di Latar Belakang sebagai Layanan `systemd` (Tetap Hidup Saat SSH Ditutup)

Buat unit `systemd` khusus untuk Quick Tunnel di `pg-app-01`:

```bash
sudo tee /etc/systemd/system/nusalaju-quick-tunnel.service >/dev/null <<'EOF'
[Unit]
Description=Nusalaju Cloudflare Quick Tunnel (URL Acak Tanpa Login)
After=network-online.target nusalaju.service
Wants=network-online.target

[Service]
Type=simple
ExecStart=/usr/bin/cloudflared tunnel --no-autoupdate --url http://127.0.0.1:3000
Restart=on-failure
RestartSec=5s

[Install]
WantedBy=multi-user.target
EOF

sudo systemctl daemon-reload
sudo systemctl enable --now nusalaju-quick-tunnel
```

Lihat URL acak `https://*.trycloudflare.com` yang sedang aktif kapan saja dengan:

```bash
sudo journalctl -u nusalaju-quick-tunnel -n 50 --no-pager | grep -oE 'https://[a-z0-9-]+\.trycloudflare\.com' | tail -n 1
```

Untuk menghentikan dan menghapus layanan Quick Tunnel saat Anda beralih ke Opsi B:

```bash
sudo systemctl disable --now nusalaju-quick-tunnel
sudo rm -f /etc/systemd/system/nusalaju-quick-tunnel.service
sudo systemctl daemon-reload
```

> **Catatan Keterbatasan Resmi Cloudflare Quick Tunnel**:
> - URL acak berubah setiap kali proses/layanan di-restart dan tidak memiliki jaminan SLA (*uptime*).
> - Maksimal **200 *in-flight requests*** (permintaan berlebih mendapat respons `429`).
> - Edge `trycloudflare.com` **tidak mendukung *Server-Sent Events* (SSE)**, sehingga pesan Live Chat CS (`/support`) tidak mengalir otomatis tanpa *refresh* halaman. Untuk produksi permanen dan Live Chat SSE real-time penuh, gunakan **Opsi B** di bawah ini.

---

## Opsi B — Produksi Permanen dengan Domain Sendiri (*Named Tunnel*)

Gunakan opsi ini untuk operasional harian yang stabil dengan URL tetap (misalnya `https://nusalaju.domainanda.com`) dan dukungan **Live Chat CS real-time (SSE)** penuh.

### Langkah B1 — Buat Tunnel di Dashboard Cloudflare

1. Masuk ke [Cloudflare Dashboard](https://dash.cloudflare.com/) (akun gratis) dengan 1 domain yang nameserver-nya sudah diarahkan ke Cloudflare DNS.
2. Buka menu **Zero Trust** (atau **Cloudflare One**) → **Networks** → **Tunnels** (atau **Connectors**).
3. Klik **Create a tunnel** → pilih **Cloudflared** → klik **Next**.
4. Beri nama tunnel, misalnya `nusalaju-pg-app-01`, lalu klik **Save tunnel**.
5. Pada halaman **Install and run a connector**, pilih **Red Hat** (kompatibel penuh dengan AlmaLinux 9.9), lalu **salin token panjang** (`eyJ...`) dari perintah `cloudflared service install <TOKEN>`.

> **Penting**: Perlakukan token tunnel (`eyJ...`) seperti kata sandi rahasia.

### Langkah B2 — Pasang Layanan `systemd` `cloudflared` di `pg-app-01`

*(Pastikan `cloudflared` sudah terpasang dari bagian Prasyarat Umum di atas)*:

```bash
sudo cloudflared service install <TOKEN_CLOUDFLARE_ANDA>
sudo systemctl enable --now cloudflared
sudo systemctl status cloudflared --no-pager
```

Pastikan status menunjukkan `active (running)` dan di Dashboard Cloudflare bagian **Connectors** berstatus **Healthy** (hijau). Jika belum terhubung, jalankan diagnostik `sudo cloudflared tunnel diag`.

### Langkah B3 — Hubungkan Domain Publik (*Public Hostname*)

Kembali ke tab **Cloudflare Dashboard** pada tunnel `nusalaju-pg-app-01`:

1. Buka tab **Public Hostname** → klik **Add a public hostname**.
2. Isi formulir:
   - **Subdomain**: `nusalaju` *(atau kosongkan untuk domain utama)*
   - **Domain**: pilih domain Anda (mis. `domainanda.com`)
   - **Path**: *(kosongkan)*
   - **Service → Type**: **`HTTP`** *(bukan HTTPS, karena koneksi dari Cloudflare Edge ke `cloudflared` sudah terenkripsi di dalam tunnel, lalu diteruskan lokal ke `127.0.0.1:3000`)*
   - **Service → URL**: **`127.0.0.1:3000`**
3. Klik **Save hostname**. Cloudflare otomatis membuat record DNS CNAME *Proxied* (awan oranye).

### Langkah B4 — Kunci `ORIGIN` & Header Proxy di `/etc/nusalaju/app.env`

Sunting `/etc/nusalaju/app.env` di `pg-app-01`:

```bash
sudo nano /etc/nusalaju/app.env
```

Setel `ORIGIN` ke domain HTTPS permanen Anda (**tanpa `/` di akhir**) beserta 3 header proxy resmi:

```ini
ORIGIN=https://nusalaju.domainanda.com
PROTOCOL_HEADER=x-forwarded-proto
HOST_HEADER=x-forwarded-host
ADDRESS_HEADER=cf-connecting-ip
```

Simpan dan restart layanan Nusalaju:

```bash
sudo systemctl restart nusalaju
sudo systemctl status nusalaju --no-pager
```

### Langkah B5 — Pengaturan Stabilitas & Keamanan di Cloudflare Dashboard

1. **SSL/TLS → Overview**: Pastikan mode enkripsi adalah **Full** atau **Full (Strict)** (hindari *Flexible* agar tidak terjadi *redirect loop*).
2. **Caching → Cache Rules**: Jangan membuat aturan **"Cache Everything"** untuk `/api/*`, `/login`, `/bookings/*`, atau `/support/*` agar **Live Chat CS real-time (SSE)** dan sesi pengguna tidak rusak.
3. **Batas Unggah**: Paket gratis Cloudflare mendukung unggah hingga **100 MB** per permintaan (jauh di atas `BODY_SIZE_LIMIT=6M` Nusalaju).
4. **Opsional — Hardening Firewall `pg-app-01`**: Jika semua akses sudah melalui Cloudflare Tunnel, Anda dapat menutup port `3000/tcp` dari jaringan luar (Zabbix `8080` & SSH tetap aman):
   ```bash
   sudo firewall-cmd --permanent --remove-port=3000/tcp
   sudo firewall-cmd --reload
   ```

---

## Mode Dual-Access: Akses Lokal `http://192.168.130.35:3000` + Online HTTPS Bersamaan (`v1.0.26`)

Mulai **`v1.0.26`**, Nusalaju menggunakan guard CSRF & deteksi skema transport adaptif (`src/lib/server/security/csrf.ts`). Artinya Anda **tidak perlu memilih salah satu**—satu kontainer yang sama otomatis melayani **keduanya secara bersamaan**:

- **Akses Lokal LAN** (`http://192.168.130.35:3000`): login, booking, admin, dan super admin berjalan normal **tanpa** galat CSRF `403`, memakai cookie non-`Secure` (kompatibel HTTP lokal), dan **tidak mengirim header HSTS** agar browser tidak terkunci ke HTTPS saat membuka IP LAN.
- **Akses Online Internet** (Cloudflare Quick Tunnel `https://*.trycloudflare.com` maupun Named Tunnel `https://nusalaju.domainanda.com`): login, booking, dan kamera QR check-in berjalan normal dengan cookie **`Secure`** serta header **HSTS** otomatis aktif.
- **Keamanan CSRF Tetap Ketat**: Permintaan `POST`/`PUT`/`PATCH`/`DELETE` lintas situs (`Origin: https://evil.example` atau `Sec-Fetch-Site: cross-site`) tetap ditolak dengan **`403 Forbidden`**.

Untuk mengaktifkan **Dual-Access**, cukup pastikan **port `3000/tcp` tetap dibuka di firewall LAN** dan isi `/etc/nusalaju/app.env` seperti berikut (tambahkan `TRUSTED_ORIGINS` hanya jika Anda memiliki domain ekstra tambahan):

```ini
ORIGIN=http://192.168.130.35:3000
PROTOCOL_HEADER=x-forwarded-proto
HOST_HEADER=x-forwarded-host
ADDRESS_HEADER=cf-connecting-ip
# Opsional: allowlist domain ekstra dipisah koma
# TRUSTED_ORIGINS=https://cadangan.domainanda.com
```

> **Catatan Firewall**: Jika Anda **masih ingin akses lokal `http://192.168.130.35:3000`**, **jangan** jalankan `firewall-cmd --remove-port=3000/tcp` pada Langkah B5.

---

## Verifikasi End-to-End & Pemeliharaan

1. **Uji Endpoint Kesehatan via HTTPS** (ganti URL dengan domain Opsi B atau URL `trycloudflare.com` Opsi A):
   ```bash
   curl -fsS https://nusalaju.domainanda.com/api/health
   ```
   Respons harus mengembalikan HTTP `200` dengan `"ok":true`, `"schemaReady":true`, dan `"version":"v1.0.26"`.
2. **Uji Login, Cookie `Secure`, & Kamera QR**:
   - Masuk sebagai **Super Admin** di `/login` → buka `/super-admin/security` dan pastikan indikator **HTTPS Origin** berstatus hijau/aktif.
   - Uji pembuatan pemesanan di `/search` (bebas galat CSRF `403`) dan pemindai kamera QR di `/staff/checkin` dari ponsel.
3. **Pembaruan `cloudflared` & Rotasi Token (Opsi B)**:
   ```bash
   # Perbarui paket cloudflared
   sudo dnf upgrade -y cloudflared && sudo systemctl restart cloudflared

   # Jika melakukan rotasi token dari Cloudflare Dashboard -> Overview -> Rotate token:
   sudo cloudflared service uninstall
   sudo cloudflared service install <TOKEN_BARU>
   sudo systemctl restart cloudflared
   ```

# Panduan Online dengan Cloudflare Tunnel (`CLOUDFLARE-TUNNEL.md`)

Panduan ini menjelaskan langkah demi langkah cara membuat aplikasi **Nusalaju (`v1.0.24`)** yang berjalan di server **AlmaLinux 9.9 Minimal** (`pg-app-01`, port lokal `3000`) dapat diakses secara **online melalui HTTPS** menggunakan **Cloudflare Tunnel (`cloudflared`)**—**tanpa perlu IP publik statis, tanpa port forwarding router, tanpa Nginx/Certbot manual, dan tanpa mengganggu layanan lokal** (Zabbix port `8080` atau klaster PostgreSQL 18 Patroni HA).

## Mengapa Memakai Cloudflare Tunnel?

- **Aman & Tanpa Port Publik**: `cloudflared` hanya membuka koneksi **keluar (*outbound*)** dari server `pg-app-01` ke jaringan Cloudflare di port `7844` (TCP/UDP). Tidak ada port masuk (*inbound*) yang perlu dibuka ke internet publik.
- **HTTPS Otomatis & Kamera QR Aktif**: Cloudflare menyediakan sertifikat SSL/TLS otomatis pada domain Anda (`https://nusalaju.domainanda.com`). Begitu `ORIGIN=https://...` diatur di Nusalaju, cookie sesi otomatis memakai flag `Secure`, header HSTS aktif, dan pemindai kamera QR check-in petugas (`/staff/checkin`) langsung berjalan lancar di ponsel.
- **Tahan Banting & Mudah Dikelola**: Dijalankan sebagai layanan `systemd` (`cloudflared.service`) yang otomatis menyala kembali saat server reboot, serta dapat dikelola langsung dari dashboard web Cloudflare.

## Alur Trafik Arsitektur

1. Pengguna membuka `https://nusalaju.domainanda.com` di browser (HTTPS terenkripsi).
2. **Cloudflare Edge** meneruskan trafik melalui terowongan terenkripsi (*outbound* port `7844` QUIC/HTTP2) menuju daemon `cloudflared` di server `pg-app-01`.
3. `cloudflared` meneruskan permintaan secara lokal ke `http://127.0.0.1:3000` (kontainer Podman **Nusalaju**).
4. Nusalaju memproses permintaan dan mengakses klaster PostgreSQL 18 Patroni HA melalui VIP PgBouncer (`192.168.130.30:6432/nusalaju_db` dan `nusalaju_db_ro`).

## Prasyarat

Pastikan 4 hal berikut sudah siap sebelum memulai:

1. **Aplikasi Nusalaju sudah aktif dan sehat** di `pg-app-01`:
   ```bash
   curl -fsS http://127.0.0.1:3000/api/health
   ```
   Pastikan respons menampilkan `"ok":true` dan `"schemaReady":true`.
2. **Akun Cloudflare (Gratis)** dan **1 domain aktif** yang nameserver-nya sudah diarahkan ke Cloudflare DNS (misalnya `domainanda.com` untuk dipakai sebagai subdomain `nusalaju.domainanda.com`).
3. **Koneksi internet keluar** dari `pg-app-01` ke Cloudflare pada port **UDP/TCP `7844`** (tunnel) dan **TCP `443`** (pembaruan & API).
4. Akses terminal SSH `root` atau `sudo` di server `pg-app-01`.

---

## Langkah 1 — Buat Tunnel di Dashboard Cloudflare

1. Masuk ke [Cloudflare Dashboard](https://dash.cloudflare.com/) lalu buka menu **Zero Trust** (atau **Cloudflare One**) → **Networks** → **Tunnels** (atau **Connectors**).
2. Klik **Create a tunnel**.
3. Pilih tipe konektor **Cloudflared**, lalu klik **Next**.
4. Beri nama tunnel yang mudah dikenali, misalnya `nusalaju-pg-app-01`, lalu klik **Save tunnel**.
5. Pada halaman **Install and run a connector**, pilih sistem operasi **Red Hat** (kompatibel penuh dengan AlmaLinux 9.9), lalu **salin token panjang** (`eyJ...`) dari perintah `cloudflared service install <TOKEN>` yang tampil di layar. Jangan tutup tab browser ini dulu.

> **Penting**: Perlakukan token tunnel (`eyJ...`) seperti kata sandi rahasia. Siapa pun yang memiliki token ini dapat menghubungkan konektor ke tunnel Anda.

---

## Langkah 2 — Pasang `cloudflared` di Server AlmaLinux 9.9 (`pg-app-01`)

Jalankan perintah berikut di terminal server `pg-app-01` menggunakan repositori RPM resmi Cloudflare:

```bash
# 1. Tambahkan repositori RPM resmi Cloudflare
curl -fsSL https://pkg.cloudflare.com/cloudflared.repo | sudo tee /etc/yum.repos.d/cloudflared.repo

# 2. Pasang paket cloudflared
sudo dnf install -y cloudflared

# 3. Verifikasi versi terpasang
cloudflared --version
```

Pasang `cloudflared` sebagai layanan `systemd` menggunakan token yang Anda salin pada Langkah 1 (ganti `<TOKEN_CLOUDFLARE_ANDA>` dengan token `eyJ...` milik Anda):

```bash
sudo cloudflared service install <TOKEN_CLOUDFLARE_ANDA>
sudo systemctl enable --now cloudflared
sudo systemctl status cloudflared --no-pager
```

Pastikan status layanan menunjukkan `active (running)` dan di tab Dashboard Cloudflare bagian **Connectors** muncul status **Healthy** (hijau).

> **Uji konektivitas jaringan (opsional jika status belum Healthy)**:
> ```bash
> sudo cloudflared tunnel diag
> ```
> Jika firewall jaringan/ISP memblokir port `7844` UDP/TCP keluar, pastikan egress port `7844` (TCP & UDP) dan `443` (TCP) diizinkan.

---

## Langkah 3 — Hubungkan Domain Publik (*Public Hostname*)

Kembali ke tab **Cloudflare Dashboard** pada tunnel `nusalaju-pg-app-01` yang baru dibuat:

1. Buka tab **Public Hostname** (atau klik **Next** dari halaman instalasi konektor), lalu klik **Add a public hostname**.
2. Isi formulir sebagai berikut:
   - **Subdomain**: `nusalaju` *(atau kosongkan jika ingin memakai domain utama)*
   - **Domain**: pilih domain Anda (mis. `domainanda.com`)
   - **Path**: *(biarkan kosong)*
   - **Service → Type**: pilih **`HTTP`** *(bukan HTTPS, karena koneksi dari Cloudflare Edge ke `cloudflared` sudah terenkripsi di dalam tunnel, sedangkan `cloudflared` berbicara langsung ke Nusalaju lokal di `127.0.0.1:3000`)*
   - **Service → URL**: isi **`127.0.0.1:3000`**
3. Klik **Save hostname**. Cloudflare otomatis membuat record DNS CNAME yang terproksi (*Proxied / awan oranye*) untuk `nusalaju.domainanda.com`.

---

## Langkah 4 — Sesuaikan `/etc/nusalaju/app.env` untuk Mode HTTPS Online

Langkah ini **wajib** dilakukan agar SvelteKit (`adapter-node`) mengenali domain HTTPS publik, mencegah galat CSRF `403 Cross-site POST form submissions are forbidden` saat login/booking, mengaktifkan cookie sesi `Secure` + HSTS, serta membaca IP pengunjung asli dari header `CF-Connecting-IP` untuk *rate limiter*.

Sunting `/etc/nusalaju/app.env` di `pg-app-01`:

```bash
sudo vi /etc/nusalaju/app.env
```

Ubah `ORIGIN` menjadi URL domain HTTPS Anda (**tanpa garis miring `/` di akhir**) dan aktifkan 3 variabel header proxy berikut:

```ini
# URL domain publik HTTPS (wajib tanpa garis miring di akhir)
ORIGIN=https://nusalaju.domainanda.com

# Header proxy resmi untuk SvelteKit adapter-node di belakang Cloudflare Tunnel
PROTOCOL_HEADER=x-forwarded-proto
HOST_HEADER=x-forwarded-host
ADDRESS_HEADER=cf-connecting-ip
```

Simpan file, lalu restart layanan Nusalaju agar konfigurasi baru langsung berlaku:

```bash
sudo systemctl restart nusalaju
sudo systemctl status nusalaju --no-pager
```

> **Catatan Penting Perilaku Akses LAN setelah Online**:
> Setelah `ORIGIN` diubah ke `https://nusalaju.domainanda.com`, seluruh aktivitas login dan pengiriman formulir (`POST`) **harus dilakukan melalui alamat HTTPS domain** tersebut—bukan lagi melalui `http://192.168.130.35:3000` (browser tidak akan mengirim cookie `Secure` lewat HTTP biasa dan proteksi CSRF akan menolak origin yang berbeda). Pengecekan kesehatan lokal `curl http://127.0.0.1:3000/api/health` tetap berjalan normal.

---

## Langkah 5 — Pengaturan Stabilitas & Keamanan di Cloudflare Dashboard

Buka domain Anda di [Cloudflare Dashboard](https://dash.cloudflare.com/) dan pastikan 3 pengaturan berikut sudah tepat:

1. **SSL/TLS → Overview**: Pastikan mode enkripsi disetel ke **Full** atau **Full (Strict)** (hindari mode *Flexible* agar tidak menimbulkan *redirect loop*).
2. **Caching → Cache Rules**: Jangan membuat aturan **"Cache Everything"** yang mencakup seluruh domain atau jalur `/api/*`, `/login`, `/bookings/*`, `/support/*`. Biarkan default Cloudflare (hanya men-cache aset statis) agar **Live Chat CS real-time (SSE)**, sesi pengguna, dan ketersediaan kursi real-time tetap lancar tanpa basi.
3. **Batas Ukuran Unggah**: Paket gratis Cloudflare mendukung unggah hingga **100 MB** per permintaan, jauh di atas batas bukti transfer Nusalaju (`BODY_SIZE_LIMIT=6M`), sehingga unggah bukti bayar WebP berjalan tanpa hambatan.

### Opsional: Hardening Firewall (`pg-app-01`)

Jika Anda sudah tidak lagi membutuhkan akses langsung LAN ke port `3000` (semua pengguna mengakses lewat domain HTTPS Cloudflare Tunnel), Anda dapat menutup port `3000/tcp` dari firewall eksternal karena `cloudflared` berkomunikasi melalui loopback `127.0.0.1:3000`:

```bash
# Opsional: tutup akses jaringan luar ke port 3000 (Zabbix 8080 & SSH tetap aman)
sudo firewall-cmd --permanent --remove-port=3000/tcp
sudo firewall-cmd --reload
```

---

## Langkah 6 — Verifikasi End-to-End (100% Online & Stabil)

Jalankan pengujian berikut dari laptop atau ponsel (gunakan jaringan data seluler agar benar-benar menguji akses internet publik):

1. **Uji Endpoint Kesehatan via HTTPS**:
   ```bash
   curl -fsS https://nusalaju.domainanda.com/api/health
   ```
   Respons harus mengembalikan HTTP `200` dengan `"ok":true`, `"schemaReady":true`, dan `"version":"v1.0.24"`.
2. **Uji Login & Cookie `Secure`**:
   Buka `https://nusalaju.domainanda.com/login` di browser, masuk dengan akun **Super Admin**, lalu buka `/super-admin/security`—pastikan indikator **HTTPS Origin** berstatus hijau/aktif.
3. **Uji Fitur Inti**:
   - Cari jadwal di `/search` dan buat pemesanan uji coba (memastikan POST form bebas galat CSRF `403`).
   - Buka `/staff/checkin` dari ponsel untuk memastikan kamera pemindai QR langsung mendapatkan izin (*Secure Context* HTTPS).
   - Kirim pesan uji coba di `/support` untuk memastikan koneksi real-time SSE tetap stabil.

---

## Pemeliharaan, Rotasi Token, & Uji Coba Cepat (*Quick Tunnel*)

### Melihat Log & Memperbarui `cloudflared`

```bash
# Melihat log layanan Cloudflare Tunnel
sudo journalctl -u cloudflared -n 50 --no-pager

# Memperbarui paket cloudflared dari repositori resmi
sudo dnf upgrade -y cloudflared
sudo systemctl restart cloudflared
```

### Rotasi Token Tunnel

Jika ingin mengganti token keamanan secara berkala:
1. Di Cloudflare Dashboard → **Networks → Tunnels** → pilih tunnel → tab **Overview** → **Rotate token**.
2. Di server `pg-app-01`, pasang ulang layanan dengan token baru:
   ```bash
   sudo cloudflared service uninstall
   sudo cloudflared service install <TOKEN_BARU>
   sudo systemctl restart cloudflared
   ```

### Alternatif Sementara Tanpa Domain (*Quick Tunnel* — Hanya untuk Demo)

Jika Anda belum memiliki domain dan hanya ingin demo sementara beberapa menit (URL acak `https://*.trycloudflare.com` akan berubah setiap kali perintah dihentikan):

```bash
cloudflared tunnel --url http://127.0.0.1:3000
```

> **Peringatan**: *Quick Tunnel* tidak cocok untuk produksi karena alamat URL selalu berubah saat restart dan Anda harus terus memperbarui `ORIGIN` di `/etc/nusalaju/app.env`. Untuk produksi yang stabil, selalu gunakan **Named Tunnel dengan domain sendiri** (Langkah 1–6 di atas).

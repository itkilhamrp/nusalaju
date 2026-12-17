# Panduan Pengguna (`USER-GUIDE.md`)

Panduan ini menjelaskan seluruh alur penggunaan **Nusalaju — Transport Reservation (`v1.0.19`)** untuk keempat peran aplikasi: **Pelanggan**, **Petugas Loket (`staff`)**, **Administrator (`admin`)**, dan **Super Admin (`super_admin`)**.

## 1. Pelanggan (Penumpang)

1. **Cari Jadwal (`/`, `/search`)**: Halaman utama dan hasil pencarian tampil *full-bleed* bergaya Traveloka dengan tab moda terhubung (**Semua**, **Bus**, **Shuttle**, **Kereta**, **Kapal Feri**), strip tanggal cepat 8 slot, serta sidebar filter & pengurutan. Tamu dapat melihat jadwal dan denah kursi tanpa login.
2. **Pilih Kursi (`/trips/[tripId]`)**: Klik kursi yang tersedia (maksimal sesuai pengaturan `max_seats_per_booking`, default 6 kursi).
3. **Buat Pesanan (`/trips/[tripId]/book`)**: Masuk/daftar akun, isi nama kontak, nomor HP khusus angka (`8–15` digit), dan nama setiap penumpang, lalu konfirmasi. Kursi ditahan selama `hold_minutes_bank_transfer` (default 30 menit).
4. **Transfer & Unggah Bukti (`/bookings/[bookingCode]`)**: Transfer sesuai nominal persis ke rekening operator, lalu unggah foto/screenshot bukti (JPG/PNG/WebP, maks. 5 MB — otomatis dikonversi ke WebP dan dihapus metadata EXIF-nya).
5. **E-Ticket & QR Code (`/bookings/[bookingCode]/ticket`)**: Setelah petugas memverifikasi transfer, status berubah menjadi **Terkonfirmasi** dan e-boarding pass siap cetak lengkap dengan QR code serta tombol salin 1-klik tersedia.
6. **Pembatalan Mandiri**: Pelanggan dapat membatalkan pesanan yang menunggu bayar/verifikasi, atau pesanan terkonfirmasi sebelum batas `cancellation_cutoff_hours` (refund sesuai persentase kebijakan).
7. **Pusat Bantuan & Live Chat CS (`/support`, `/support/[ticketCode]`)**:
   - Baca jawaban FAQ populer langsung secara inline tanpa redirect, atau buat tiket bantuan (maksimal 1 sesi aktif per akun).
   - Obrolan berlangsung real-time via SSE tanpa refresh. Tiket baru yang belum diambil petugas dalam **15 menit** (di-reset jika dikembalikan ke antrean) atau tiket **Terselesaikan** yang belum dikonfirmasi pelanggan dalam **5 menit** akan ditutup otomatis oleh sistem.
   - Setelah sesi yang pernah ditangani petugas ditutup, pelanggan dapat memberikan penilaian **CSAT 1–5 Bintang** beserta ulasan singkat.

## 2. Petugas Loket (`staff`)

1. **Dasbor Petugas (`/staff`)**: Memantau 4 KPI operasional langsung, antrean verifikasi transfer FIFO, dan daftar keberangkatan hari ini.
2. **Penjualan Loket Tunai (`/staff/counter`)**: Pilih jadwal, klik kursi, isi data penumpang, dan masukkan uang tunai via **Uang Pas** atau tombol pecahan Rupiah cepat (kembalian dihitung otomatis; tombol terbitkan tiket terkunci hingga nominal mencukupi).
3. **Verifikasi Transfer FIFO (`/staff/verifications`)**: Periksa antrean paling lama, tinjau foto bukti transfer, setujui setelah mencocokkan mutasi bank, atau tolak dengan alasan jelas.
4. **Check-In Penumpang (`/staff/check-in`)**: Terima **Kode Tiket (12 karakter)** atau **Kode Booking (8 karakter)**, ketik/tempel dari clipboard, pindai QR via kamera desktop/ponsel (dukungan multi-kamera & mode cermin), atau unggah gambar QR.
5. **Manifest Penumpang (`/staff/trips/[tripId]/manifest`)**: Daftar penumpang terkonfirmasi dengan progress bar *boarding*, tombol check-in 1-klik, dan format siap cetak.
6. **Pencarian Pesanan & Refund (`/staff/bookings`)**: Cari pesanan, lakukan pembatalan staf (`policy`, `full`, `none`), dan tandai refund sudah dibayarkan.
7. **Antrean & Live Chat CS (`/staff/support`, `/staff/support/[ticketCode]`)**:
   - Ambil sesi dari tab **Antrean Belum Diambil** (`Ambil Sesi Ini`) untuk menjadi penanggung jawab eksklusif.
   - Petugas lain yang membuka sesi aktif masuk ke **Mode Pantau (Read-Only)** dan dapat mengirim **Ajukan Ambil Alih Sesi** yang memerlukan persetujuan agen pemilik (atau eskalasi supervisor oleh `admin` setelah 120 detik).
   - Petugas dapat mengembalikan sesi ke antrean (*requeue* dengan reset timer 15 menit) sambil mempertahankan atribusi petugas terakhir pada riwayat arsip.

## 3. Administrator Operasional (`admin`)

- **Master Data**: Kelola stasiun (`/admin/stations`), rute (`/admin/routes`), armada & editor denah kursi 2 kolom + batch toggle (`/admin/vehicles`).
- **Jadwal Trip**: Tambah/batal jadwal tunggal (`/admin/trips`) atau generate jadwal massal hingga 92 hari dengan pratinjau bentrok armada (`/admin/trips/generate`).
- **Pengguna**: Kelola akun `customer`, `staff`, dan `admin` (`/admin/users`). *(Demi keamanan pemisahan tugas, akun `super_admin` hanya dapat dikelola oleh Super Admin.)*
- **Pengaturan Bisnis**: Konfigurasi rekening bank operator, batas hold, batas batal, dan persentase refund (`/admin/settings`).
- **Laporan & Audit**: Laporan penjualan & okupansi beserta ekspor CSV (`/admin/reports`) dan log audit (`/admin/audit-logs`).
- **Kesehatan Klaster HA**: Pantau status Primary & Replica PostgreSQL Patroni serta uji `health_probe` (`/admin/cluster-health`).

## 4. Super Admin — Konsol Akar Sistem (`super_admin`, `/super-admin/*`)

Peran `super_admin` berfokus murni pada infrastruktur, keamanan, dan keandalan sistem (terpisah dari operasional loket/check-in):

1. **Ringkasan Sistem (`/super-admin`)**: Memantau versi runtime, uptime, penggunaan memori proses, *event loop lag*, status database, dan ringkasan keamanan aktif.
2. **Database & SQL Inspector (`/super-admin/database`)**:
   - Melihat jumlah baris dan ukuran seluruh tabel, memantau koneksi aktif PostgreSQL 18 (`pg_stat_activity`), dan menjalankan **Uji Tulis-Baca Live (Live Probe)**.
   - Menjalankan kueri diagnostik baca-saja (`SELECT`/`EXPLAIN`/`SHOW`) dengan batas 100 baris, timeout 3 detik, penyensoran otomatis kolom sensitif, serta ekspor hasil ke **CSV / JSON**.
3. **Trafik HTTP Live (`/super-admin/traffic`)**: Memantau RPS 60 detik, distribusi status `2xx/3xx/4xx/5xx`, latensi `p50/p95/p99`, 10 rute tersibuk, filter khusus error `4xx/5xx`, dan tombol reset counter telemetri teraudit.
4. **Safe Diagnostic Shell (`/super-admin/shell`)**: Menjalankan 14 perintah diagnostik terverifikasi (`help`, `status`, `memory`, `traffic`, `db stats`, `sessions`, `sse`, `env`, `sweeper run`, `audit tail`, `ratelimit`, `maintenance`, `probe`, `routes`) tanpa eksekusi OS shell (Zero-RCE).
5. **Kontrol Akses & Sesi Global (`/super-admin/access`)**: Mencari akun, mengelola peran termasuk `super_admin` (dengan penjaga `LAST_SUPER_ADMIN`), mereset kata sandi sementara secara langsung, mencabut sesi per akun, atau menjalankan **Emergency Revoke Semua Sesi Lain** tanpa mengeluarkan sesi Super Admin yang sedang aktif.
6. **Keamanan & Maintenance Mode (`/super-admin/security`)**:
   - Mengaktifkan/menonaktifkan **Mode Pemeliharaan** (`503 Service Unavailable` + `Retry-After: 300`) dengan pesan kustom ID/EN sambil tetap mengizinkan akses Super Admin, `/login`, `/logout`, dan `/api/health`.
   - Menginspeksi dan mereset bucket **Rate Limiter** aktif (per bucket IP maupun global) serta memeriksa header keamanan HTTP aktif.
7. **Audit Keamanan & Ekspor (`/super-admin/audit`)**: Menelusuri log audit sistem dan mengunduh bukti audit dalam format **CSV** (aman dari *OWASP CSV Formula Injection*) maupun **JSON** via `/api/super-admin/audit/export`.

## 5. Panduan Interaktif & Pengaturan Bahasa

- **Cara Pesan (`/guide`)**: Panduan interaktif 6 langkah yang membaca aturan operator aktif secara dinamis dari database.
- **Ganti Bahasa (`IDR | ID` / `IDR | EN`)**: Tersedia di pojok kanan atas bilah navigasi untuk beralih antara Bahasa Indonesia dan English secara instan.

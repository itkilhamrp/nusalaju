# Panduan Pengguna (`USER-GUIDE.md`)

## 1. Pelanggan (Penumpang)

1. **Cari Jadwal (`/`, `/search`)**: Pilih stasiun asal, tujuan, tanggal keberangkatan, dan moda transportasi (`bus`, `shuttle`, `train`, `ferry`). Tamu dapat melihat jadwal dan denah kursi tanpa login.
2. **Pilih Kursi (`/trips/[tripId]`)**: Klik kursi yang tersedia (maksimal sesuai pengaturan `max_seats_per_booking`, default 6 kursi).
3. **Buat Pesanan (`/trips/[tripId]/book`)**: Masuk/daftar akun, isi nama kontak dan nama setiap penumpang, lalu konfirmasi. Kursi akan ditahan selama `hold_minutes_bank_transfer` (default 30 menit).
4. **Transfer & Unggah Bukti (`/bookings/[bookingCode]`)**: Transfer sesuai nominal persis ke rekening operator yang tampil, lalu unggah foto/screenshot bukti (JPG/PNG/WebP, maks. 5 MB (otomatis dikonversi ke WebP)).
5. **E-Ticket & QR Code (`/bookings/[bookingCode]/ticket`)**: Setelah petugas memverifikasi transfer, status berubah menjadi **Terkonfirmasi** dan e-ticket siap cetak beserta QR code tersedia.
6. **Pembatalan Mandiri**: Pelanggan dapat membatalkan pesanan yang masih menunggu bayar/verifikasi, atau pesanan terkonfirmasi sebelum batas waktu `cancellation_cutoff_hours` (refund sesuai persentase kebijakan).

## 2. Petugas Loket (`staff`)

1. **Dasbor Petugas (`/staff`)**: Melihat jumlah antrean verifikasi transfer dan daftar keberangkatan hari ini.
2. **Penjualan Loket Tunai (`/staff/counter`)**: Pilih jadwal, klik kursi, isi nama penumpang, dan terbitkan e-ticket terkonfirmasi seketika.
3. **Verifikasi Transfer FIFO (`/staff/verifications`)**: Buka antrean paling lama, periksa foto bukti transfer, centang konfirmasi mutasi bank untuk menyetujui, atau tolak dengan alasan jelas.
4. **Check-In Penumpang (`/staff/check-in`)**: Ketik kode tiket (`TKT-...`) atau pindai QR code via kamera (pada konteks HTTPS/localhost yang mendukung `BarcodeDetector`). Tiket yang sudah check-in tidak dapat dipindai ulang.
5. **Manifest Penumpang (`/staff/trips/[tripId]/manifest`)**: Daftar lengkap penumpang terkonfirmasi dan status check-in, siap cetak.
6. **Pencarian Pesanan & Refund (`/staff/bookings`)**: Cari pesanan, lakukan pembatalan staf dengan pilihan refund (`policy`, `full`, `none`), dan tandai refund sudah dibayarkan (`markRefundPaid`).

## 3. Administrator (`admin`)

- **Master Data**: Kelola stasiun (`/admin/stations`), rute (`/admin/routes`), armada & toggle kursi aktif/rusak (`/admin/vehicles`).
- **Jadwal Trip**: Tambah/batal jadwal tunggal (`/admin/trips`) atau generate jadwal massal hingga 92 hari dengan pratinjau bentrok armada (`/admin/trips/generate`).
- **Pengguna**: Tambah akun `staff`/`admin`/`customer`, aktif/nonaktifkan pengguna, dan reset kata sandi (`/admin/users`).
- **Pengaturan Bisnis**: Konfigurasi rekening bank operator, batas hold, batas batal, dan persentase refund (`/admin/settings`).
- **Laporan & Audit**: Laporan penjualan & okupansi beserta ekspor CSV (`/admin/reports`) dan log audit (`/admin/audit-logs`).
- **Kesehatan Klaster HA**: Pantau IP Primary & Replica PostgreSQL Patroni serta jalankan uji tulis-baca `health_probe` (`/admin/cluster-health`).


## Panduan Interaktif di Dalam Aplikasi (`/guide`)

Pengguna baru dapat membuka menu **Cara Pesan** (`/guide`) langsung dari bilah navigasi atas atau halaman utama untuk membaca 6 langkah pemesanan tiket, arti setiap label status pesanan, dan jawaban pertanyaan umum (FAQ) dalam Bahasa Indonesia maupun Bahasa Inggris.
## Pusat Bantuan & Customer Service (`/support` & `/staff/support`)

- **Pelanggan (`/support`)**: Dapat membaca topik bantuan populer tanpa login. Setelah masuk, pelanggan dapat membuat tiket bantuan baru, melampirkan kode booking secara otomatis (termasuk lewat tombol **Butuh Bantuan Pesanan Ini?** pada halaman detail pesanan), memantau status penanganan (`Terbuka`, `Sedang Ditangani`, `Terselesaikan`, `Ditutup`), dan berbalas pesan langsung dengan tim CS.
- **Petugas & Admin (`/staff/support`)**: Dapat memfilter antrean tiket berdasarkan status, kategori, atau kata kunci, memeriksa pesanan terkait dalam satu klik, memakai **Template Balasan Cepat CS**, serta memperbarui status tiket secara langsung.

## Check-In QR dengan Kamera Desktop & Mobile (`/staff/check-in`)

- Petugas loket pada **desktop maupun ponsel** dapat mengaktifkan kamera (webcam bawaan laptop atau kamera USB eksternal melalui menu pemilih kamera) untuk memindai QR e-tiket penumpang secara langsung.
- Tersedia tombol **Mode Cermin** (*mirror*) untuk webcam depan serta opsi **Unggah Foto QR** jika kamera sedang tidak tersedia.

## Pengaturan Bahasa & Tampilan Mobile (`v1.0.11`)

- **Ganti Bahasa (`IDR | ID` / `IDR | EN`)**: Klik tombol bendera di pojok kanan atas bilah navigasi untuk membuka menu pilihan **Bahasa Indonesia** atau **English** beserta informasi mata uang aktif **IDR**.
- **Navigasi Geser Mobile**: Pada layar ponsel, strip tanggal cepat, tab moda transportasi, dan menu cepat petugas/admin dapat digeser mulus dengan jari (*touch swipe*) tanpa tampilan scrollbar horizontal yang mengganggu.

## Pusat Bantuan Instan & Percakapan CS Real-Time (`v1.0.12`)

- **Cari & Baca Jawaban Langsung di `/support`**: Ketik kata kunci (mis. *refund*, *e-ticket*, *check-in*) atau pilih salah satu dari 6 kategori bantuan untuk membuka jawaban langsung di tempat. Jika masih memerlukan bantuan staf, klik **Buat Tiket untuk Topik Ini** agar kategori dan subjek terisi otomatis.
- **Obrolan CS Real-Time Tanpa Refresh**: Pada halaman detail tiket (`/support/[ticketCode]` untuk pelanggan dan `/staff/support/[ticketCode]` untuk petugas), balasan baru dan perubahan status tiket muncul seketika melalui koneksi **Live SSE** tanpa perlu memuat ulang browser.

## Input Nomor HP, Kasir Tunai Loket & Alur Live Chat CS (`v1.0.13`)

- **Input Nomor HP Khusus Angka**: Kolom nomor HP pada pemesanan tiket, pendaftaran akun, profil, manajemen pengguna, dan loket tunai otomatis menolak huruf/simbol sejak awal pengetikan maupun saat menempel (*paste*) sehingga data selalu rapi (`8–15` digit angka).
- **Pembayaran Tunai Loket (`/staff/counter`)**: Petugas cukup mengetuk tombol **Uang Pas** atau pecahan Rupiah cepat (mis. Rp 200.000) atau mengetik nominal uang diterima dari penumpang. Kembalian dihitung otomatis dan tombol terbitkan tiket baru aktif jika nominal tunai telah memenuhi total tagihan.
- **Alur Live Chat CS Lengkap (`/support/[ticketCode]` & `/staff/support/[ticketCode]`)**:
  1. **Antrean & Pengambilan Sesi**: Tiket baru masuk ke tab **Antrean Belum Diambil**. Petugas mengklik **Ambil Sesi Ini** untuk mulai melayani pelanggan secara eksklusif (pelanggan langsung melihat nama agen yang bergabung).
  2. **Mode Pantau & Ambil Alih**: Staf atau admin lain yang membuka sesi milik agen lain akan melihat **Mode Pantau (Read-Only)** agar tidak terjadi balasan ganda, dan dapat mengklik **Ambil Alih Sesi** bila diperlukan eskalasi.
  3. **Konfirmasi Selesai, Penutupan & Rating CSAT**: Setelah masalah selesai, petugas menandai sesi sebagai **Terselesaikan**. Pelanggan dapat memilih **Ya, Selesai & Tutup** (atau **Belum, Lanjutkan**), kemudian memberikan rating **1–5 Bintang** beserta ulasan singkat pada transkrip obrolan yang sudah ditutup.

## Aturan Sesi Aktif, Batas Waktu Otomatis & Konfirmasi Ambil Alih CS (`v1.0.14`)

- **Satu Sesi Live Chat Aktif per Akun**: Selama Anda masih memiliki percakapan CS berstatus *Terbuka*, *Sedang Ditangani*, atau *Terselesaikan*, halaman `/support` akan menampilkan tombol **Lanjutkan Percakapan Aktif** dan menunda pembuatan tiket baru hingga sesi aktif ditutup.
- **Batas Waktu Otomatis (Hitung Mundur Langsung)**:
  - Tiket baru yang belum diambil petugas dalam **15 menit** akan ditutup otomatis oleh sistem.
  - Tiket yang telah ditandai **Terselesaikan** oleh petugas namun belum dikonfirmasi pelanggan dalam **5 menit** akan ditutup otomatis oleh sistem.
- **Konfirmasi Ambil Alih Antar Petugas CS**: Petugas lain yang memantau tiket kini harus mengirim **Ajukan Ambil Alih Sesi** kepada agen penanggung jawab. Agen pemilik dapat **Setujui** atau **Tolak**, sedangkan *Admin* dapat melakukan **Ambil Alih Paksa (Supervisor)** bila permintaan tidak direspons lebih dari 2 menit.

## Pengembalian ke Antrean (*Requeue*), Atribusi Petugas & CSAT (`v1.0.15`)

- **Timer Antrean 15 Menit Baru**: Jika petugas mengembalikan sesi ke antrean CS, timer antrean 15 menit otomatis diatur ulang sejak waktu pengembalian sehingga sesi tidak langsung tertutup otomatis.
- **Riwayat Petugas Penanggung Jawab**: Apabila pelanggan mengakhiri percakapan (atau antrean kedaluwarsa) setelah sesi pernah ditangani lalu dikembalikan ke antrean, sistem menampilkan status **"Dikembalikan ke Antrean Sebelum Ditutup"** beserta nama petugas terakhir yang menangani.
- **Penilaian Layanan (CSAT)**: Pelanggan tetap dapat memberikan rating 1–5 bintang untuk sesi yang pernah ditangani petugas manusia (termasuk yang ditutup setelah dikembalikan ke antrean), sedangkan sesi yang ditutup sebelum pernah diambil petugas tetap tidak menampilkan formulir CSAT.

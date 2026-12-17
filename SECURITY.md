# Kebijakan Keamanan (`SECURITY.md`)

## Model Keamanan Aplikasi

1. **Hashing Kata Sandi (OWASP `scrypt`)**:
   - Menggunakan `node:crypto` `scrypt` dengan parameter `N=32768 (2^15)`, `r=8`, `p=3` (~32 MiB), salt acak 16 byte, dan perbandingan waktu konstan `crypto.timingSafeEqual`.
   - Format penyimpanan PHC: `scrypt$N=32768,r=8,p=3$<saltHex>$<hashHex>`.
2. **Sesi, Cookie & Perlindungan Brute-Force**:
   - Token sesi acak 32 byte di-hash dengan SHA-256 sebelum disimpan di tabel `sessions`.
   - Cookie `session` menggunakan `HttpOnly`, `SameSite=Lax`, dan `Secure` otomatis saat `ORIGIN` memakai `https://`.
   - Penguncian akun sementara (`ACCOUNT_LOCKED`) setelah 5 kegagalan login beruntun (15 menit).
   - **Sliding-Window Rate Limiter** (`src/lib/server/security/rate-limit.ts`) membatasi laju permintaan sensitif per IP/pengguna (`RATE_LIMITED`, HTTP `429`): login (10/15 menit), registrasi (5/15 menit), ganti kata sandi (8/15 menit), dan check-in loket (60/menit).
   - Perubahan kata sandi (sendiri atau reset oleh admin) mencabut seluruh sesi aktif pengguna.
3. **Header Keamanan HTTP Modern (OWASP)**:
   - Seluruh respons aplikasi menyertakan `Content-Security-Policy` (tanpa inline script bebas), `Permissions-Policy` (kamera hanya `self` untuk pemindai QR check-in), `Cross-Origin-Opener-Policy: same-origin`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, serta `Strict-Transport-Security` otomatis saat `ORIGIN` menggunakan `https://`.
4. **Otorisasi & Proteksi Data**:
   - Seluruh rute `/staff/*` mewajibkan peran `staff` atau `admin`.
   - Seluruh rute `/admin/*` mewajibkan peran `admin`.
   - Endpoint `GET /api/health` publik hanya mengembalikan status dasar (`ok`, `mode`, `latencyMs`, `version`, `timestamp`); detail IP node internal PostgreSQL/Patroni (`rwNodeIp`, `roNodeIp`) hanya dikembalikan bagi sesi `admin`.
   - Endpoint bukti pembayaran `/payments/[paymentId]/proof` memverifikasi kepemilikan booking atau peran `staff`/`admin`, menerapkan `X-Content-Type-Options: nosniff` dan `Cache-Control: private, no-store`.
   - Validasi unggahan gambar menggunakan pengecekan **magic bytes** asli (JPEG/PNG/WebP, maks. 5 MB, otomatis dikonversi ke WebP dan dibersihkan metadata EXIF/GPS-nya), tidak mempercayai ekstensi atau header MIME klien.
   - Proteksi **Open Redirect** (`sanitizeRedirectTo`), **CSV Formula Injection** (`escapeCsvCell`), dan validasi ketat format tanggal `YYYY-MM-DD` pada header `Content-Disposition` ekspor CSV.
5. **12-Factor & Rahasia**:
   - Tidak ada kredensial, secret, atau IP infrastruktur yang ditanamkan di dalam `src/` maupun `deploy/podman/Containerfile`.
   - File `/etc/transport-reservation/app.env` wajib memiliki izin `chmod 600`.
   - Aplikasi berjalan sebagai user non-root (`node`, UID `1000`) di dalam kontainer Podman.

## Melaporkan Kerentanan

Jika Anda menemukan celah keamanan, jangan membuka issue publik. Laporkan secara privat kepada pengelola repositori dengan detail langkah reproduksi dan dampak potensial.

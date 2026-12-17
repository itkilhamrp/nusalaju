# Kebijakan Keamanan (`SECURITY.md`)

## Model Keamanan Aplikasi (`v1.0.25`)

- **Publikasi Zero-Inbound & Anti-Spoofing IP**: Di balik Cloudflare Tunnel (*Named Tunnel* maupun *Quick Tunnel*), `getClientIp()` memprioritaskan header otoritatif `CF-Connecting-IP` sebelum `X-Forwarded-For`, dan mode *Dynamic Proxy Origin* (`PROTOCOL_HEADER` + `HOST_HEADER`) mengaktifkan cookie `Secure` serta HSTS secara otomatis untuk trafik HTTPS.

1. **Hashing Kata Sandi (OWASP `scrypt`)**:
   - Menggunakan `node:crypto` `scrypt` dengan parameter `N=32768 (2^15)`, `r=8`, `p=3` (~32 MiB, `maxmem: 64 MiB`), salt acak 16 byte, dan perbandingan waktu konstan `crypto.timingSafeEqual`.
   - Format penyimpanan PHC: `scrypt$N=32768,r=8,p=3$<saltHex>$<hashHex>`.
   - Skrip bootstrap `scripts/create-admin.ts` / `tools/create-admin.mjs` menolak flag `--password` di baris perintah agar kata sandi tidak pernah tercatat di `ps aux` atau riwayat shell.
2. **Sesi, Cookie & Perlindungan Brute-Force**:
   - Token sesi acak 32 byte di-hash dengan SHA-256 sebelum disimpan di tabel `sessions`, disertai pelacakan `locals.sessionId`.
   - Cookie `session` menggunakan `HttpOnly`, `SameSite=Lax`, dan `Secure` otomatis saat `ORIGIN` memakai `https://`.
   - Penguncian akun sementara (`ACCOUNT_LOCKED`) setelah 5 kegagalan login beruntun selama 15 menit.
   - **Sliding-Window Rate Limiter** (`src/lib/server/security/rate-limit.ts`) membatasi laju permintaan sensitif per IP/pengguna (`RATE_LIMITED`, HTTP `429`): login (10/15 menit), registrasi (5/15 menit), ganti kata sandi (8/15 menit), dan check-in loket (60/menit). Super Admin dapat memantau dan mereset bucket secara teraudit di `/super-admin/security`.
   - Perubahan/reset kata sandi mencabut seluruh sesi aktif pengguna; Super Admin juga memiliki **Emergency Revoke All Other Sessions** yang otomatis melindungi sesi Super Admin aktif (`locals.sessionId`).
3. **Header Keamanan HTTP Modern (OWASP)**:
   - Seluruh respons aplikasi menyertakan `Content-Security-Policy` (tanpa inline script bebas), `Permissions-Policy` (kamera hanya `self` untuk pemindai QR check-in), `Cross-Origin-Opener-Policy: same-origin`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, serta `Strict-Transport-Security` otomatis saat `ORIGIN` menggunakan `https://`.
4. **Otorisasi 4 Peran & Pemisahan Tugas (*Separation of Duties*)**:
   - `/staff/*` mewajibkan peran `staff` atau `admin`.
   - `/admin/*` mewajibkan peran `admin`.
   - `/super-admin/*` dan `/api/super-admin/*` mewajibkan peran **`super_admin`** (seluruh peran lain termasuk `admin` menerima `403 Forbidden`).
   - **Anti-Privilege-Escalation**: Admin operasional diblokir (`403`) saat mencoba membuat, memodifikasi, menonaktifkan, atau mereset kata sandi akun `super_admin`. Penjaga `LAST_SUPER_ADMIN` (`409`) mencegah penurunan/penonaktifan Super Admin aktif terakhir.
   - **Maintenance Mode (`503 Service Unavailable` + `Retry-After: 300`)**: Dikelola di `/super-admin/security` dengan bypass aman bagi sesi `super_admin`, `/login`, `/logout`, `/api/health`, dan aset statis.
5. **Keamanan Modul Super Admin Pro & Proteksi Data**:
   - **Read-Only SQL Inspector (`/super-admin/database`)**: Hanya mengizinkan `SELECT`/`EXPLAIN`/`SHOW`, memblokir DDL/DML/komentar/multi-pernyataan (`SQL_QUERY_FORBIDDEN`), memaksa transaksi `READ ONLY` + `SET LOCAL statement_timeout = '3000ms'` pada PostgreSQL, membatasi 100 baris, dan otomatis menyensor `password_hash`/`token_hash`.
   - **Zero-RCE Safe Shell (`/super-admin/shell`)**: Hanya menjalankan 14 perintah diagnostik *allowlist* teraudit tanpa pernah memanggil `child_process` atau OS shell.
   - **Anti-IDOR & Proteksi Aset**: Endpoint `GET /api/health` publik hanya menampilkan status dasar (`ok`, `mode`, `latencyMs`, `version`, `timestamp`); IP node Patroni hanya tampil bagi `admin`/`super_admin`. Bukti bayar `/payments/[paymentId]/proof` memeriksa kepemilikan booking atau peran `staff`/`admin` dengan `Cache-Control: private, no-store` dan `X-Content-Type-Options: nosniff`. Unggahan gambar divalidasi lewat **magic bytes**, dibatasi 5 MB, dikonversi ke WebP, dan dihapus metadata EXIF/GPS-nya.
   - **Anti Open Redirect & OWASP CSV Formula Injection**: Menggunakan `sanitizeRedirectTo`, `escapeCsvCell`, dan `_sanitizeCsvCell` pada seluruh ekspor CSV (laporan admin, hasil SQL, dan `/api/super-admin/audit/export`).
6. **12-Factor & Rahasia**:
   - Tidak ada kredensial, secret, atau IP infrastruktur yang ditanamkan di dalam `src/` maupun `deploy/podman/Containerfile`.
   - File `/etc/nusalaju/app.env` wajib memiliki izin `chmod 600`.
   - Aplikasi berjalan sebagai user non-root (`node`, UID `1000`) di dalam kontainer Podman.

## Melaporkan Kerentanan

Jika Anda menemukan celah keamanan, jangan membuka issue publik. Laporkan secara privat kepada pengelola repositori dengan detail langkah reproduksi dan dampak potensial.

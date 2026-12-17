# Nusalaju (`v1.0.26`)

**Nusalaju** adalah aplikasi web reservasi tiket & kursi transportasi point-to-point (**bus**, **shuttle**, **kereta**, **kapal feri**) dengan denah kursi bernomor, pembayaran transfer bank manual + verifikasi loket FIFO, penjualan tunai loket (*walk-in*), e-boarding pass QR code, check-in kamera lintas perangkat, Live Chat CS real-time (SSE), konsol akar sistem **Super Admin Pro**, serta integrasi native **PostgreSQL 18 Patroni HA + PgBouncer + Keepalived VIP** di **AlmaLinux 9.9 Minimal** (Podman Quadlet).

- **Lisensi**: GNU AGPL-3.0-or-later (`LICENSE`) dengan header otomatis kompatibel Google `addlicense` (`SPDX-License-Identifier: AGPL-3.0-or-later`).
- **Versi**: `v1.0.26` — Lihat riwayat perubahan lengkap di **[CHANGELOG.md](CHANGELOG.md)**.
- **Stack**: SvelteKit 3 (`@sveltejs/kit@3`), Svelte 5 (Runes), Konsta UI v5 (iOS `#0066CC` + `#C2410C` WCAG 2.2 AA), Tailwind CSS v4, TypeScript 6, Node.js `>= 22.17`, PostgreSQL 18 (`postgres.js`), Zod v4, Vitest v5.

## Mulai Cepat (Mode Memori — Tanpa PostgreSQL)

```bash
pnpm install
pnpm dev
```

Buka `http://localhost:5173`. Secara default (`DATA_SOURCE=memory`), aplikasi memuat data contoh stasiun, rute, armada, jadwal keberangkatan, dan 4 akun demo lokal (hanya aktif di mode memori):

| Peran | Email | Kata Sandi | Ruang Kerja |
| --- | --- | --- | --- |
| Super Admin | `superadmin@demo.test` | `demo12345` | `/super-admin` |
| Admin | `admin@demo.test` | `demo12345` | `/admin` |
| Staff | `staff@demo.test` | `demo12345` | `/staff` |
| Customer | `customer@demo.test` | `demo12345` | `/` |

## Daftar Dokumentasi

- [Catatan Perubahan (Changelog)](CHANGELOG.md)
- [Panduan Deployment & Build Podman Release (AlmaLinux 9.9 + Patroni HA + `gh` CLI)](docs/DEPLOYMENT.md)
- [Panduan Online HTTPS dengan Cloudflare Tunnel (`cloudflared`)](docs/CLOUDFLARE-TUNNEL.md)
- [Panduan Upgrade, Migrasi Layanan & Rollback](docs/UPDATING.md)
- [Referensi Konfigurasi Variabel Lingkungan](docs/CONFIGURATION.md)
- [Panduan Pengguna (Penumpang, Petugas Loket, Admin, Super Admin)](docs/USER-GUIDE.md)
- [Panduan Pengembangan & Pengujian](docs/DEVELOPMENT.md)
- [Arsitektur Sistem & Failover Patroni HA](docs/ARCHITECTURE.md)
- [Konvensi Kode, Error Code & Lisensi](docs/CONVENTIONS.md)
- [Pemecahan Masalah (Troubleshooting)](docs/TROUBLESHOOTING.md)
- [Checklist Produksi](docs/CHECKLIST.md)
- [Kebijakan Keamanan](SECURITY.md)
- [Atribusi Fotografi Asli](ATTRIBUTION.md)

## Skrip Utama (`package.json`)

```bash
pnpm run license:check    # Verifikasi header SPDX AGPL-3.0-or-later seluruh source file
pnpm run i18n:check       # Validasi paritas 100% kunci & parameter id.json <-> en.json
pnpm run check            # svelte-kit sync && svelte-check (TypeScript 6)
pnpm run test             # Unit test + Memory contract test (Vitest v5)
pnpm run test:integration # Integration & Postgres contract test (butuh PostgreSQL)
pnpm run build            # Build produksi SvelteKit (adapter-node)
pnpm run build:tools      # Bundle CLI migrate.mjs & create-admin.mjs ke tools/
pnpm run db:migrate       # Jalankan migrasi PostgreSQL (001-006)
pnpm run admin:create     # Buat akun Admin atau Super Admin (--role super_admin)
```

## Rilis Podman & GitHub CLI (`gh`)

Workflow `.github/workflows/build-podman-release.yml` dapat dipicu otomatis lewat tag `v*` maupun manual dari terminal menggunakan GitHub CLI (`gh`). Catatan rilis untuk setiap versi diekstrak secara otomatis dari `CHANGELOG.md` ke halaman GitHub Releases:

```bash
# Memicu Build Podman Release (otomatis memakai versi package.json atau tentukan tag SemVer)
gh workflow run build-podman-release.yml --ref main -f version=v1.0.26

# Memantau progres build secara langsung hingga selesai
RUN_ID=$(gh run list --workflow=build-podman-release.yml --limit 1 --json databaseId --jq '.[0].databaseId')
gh run watch "$RUN_ID" --exit-status

# Mengunduh 6 aset GitHub Release (nusalaju-v1.0.26.oci.tar.gz, .sha256, nusalaju.container, .env, update-from-release.sh)
gh release download v1.0.26 -D ./release-v1.0.26
```

Panduan lengkap build lokal Podman, instalasi Quadlet AlmaLinux 9.9 (`/etc/nusalaju/app.env`), dan *auto-rollback* tersedia di [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) dan [docs/UPDATING.md](docs/UPDATING.md).

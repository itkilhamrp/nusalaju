# Panduan Pengembangan & Pengujian (`DEVELOPMENT.md`)

## 1. Prasyarat Lokal

- **Node.js `>= 22.17`** (diverifikasi pada `v22.24.0` LTS)
- **pnpm** (`corepack enable` — terkunci pada `pnpm@12.25.1` di `package.json`; **jangan** gunakan `npm` atau `yarn`)
- Opsional: **PostgreSQL 16–18** (atau `podman compose up -d` menggunakan `compose.yml`) untuk pengujian integrasi
- Opsional: **Podman** (build/uji kontainer OCI lokal) & **GitHub CLI (`gh`)** (memicu workflow CI/CD & rilis dari terminal)

## 2. Menjalankan Aplikasi Lokal (Mode Memori)

```bash
pnpm install
pnpm dev
```

Buka `http://localhost:5173`. Secara default (`DATA_SOURCE=memory`), aplikasi memuat data contoh stasiun, rute, armada, jadwal keberangkatan, dan **4 akun demo** (hanya aktif di mode memori):

| Peran | Email | Kata Sandi | Halaman Awal |
| --- | --- | --- | --- |
| Super Admin | `superadmin@demo.test` | `demo12345` | `/super-admin` |
| Admin | `admin@demo.test` | `demo12345` | `/admin` |
| Staff | `staff@demo.test` | `demo12345` | `/staff` |
| Customer | `customer@demo.test` | `demo12345` | `/` |

## 3. Menjalankan Lokal dengan PostgreSQL

```bash
cp deploy/podman/.env.universal.example .env
# Sesuaikan DATA_SOURCE=postgres, DATABASE_URL, dan SESSION_SECRET pada .env
pnpm run db:migrate

# Buat akun Super Admin atau Admin lokal (interaktif, kata sandi tersembunyi)
pnpm run admin:create -- --role super_admin
pnpm run admin:create -- --role admin

pnpm dev
```

## 4. Gerbang Kualitas & Pengujian Wajib

Jalankan seluruh perintah berikut sebelum commit atau menerbitkan rilis:

```bash
pnpm run license:check     # Verifikasi header SPDX AGPL-3.0-or-later seluruh source file
pnpm run i18n:check        # Memastikan paritas 100% kunci & parameter id.json <-> en.json
pnpm run check             # SvelteKit 3 sync + svelte-check (TypeScript 6, 0 errors/warnings)
pnpm run test              # Unit test + Memory repository contract suite (Vitest v5)
pnpm run test:integration  # Postgres contract + integration suite (wajib DATABASE_URL)
pnpm run build             # Build produksi SvelteKit (adapter-node)
pnpm run build:tools       # Bundle CLI migrate.mjs & create-admin.mjs via esbuild
```

Untuk menambahkan header lisensi SPDX otomatis ke berkas baru:

```bash
pnpm run license:add
```

## 5. Uji Build Kontainer Podman & Pemicuan GitHub Actions (`gh`)

```bash
# Build & uji kontainer Podman secara lokal
podman build --format docker \
  --build-arg APP_VERSION=v1.0.19 \
  -f deploy/podman/Containerfile \
  -t localhost/transport-reservation:v1.0.19 .

# Memicu rilis GitHub Actions (Build Podman Release) langsung dari terminal
gh workflow run build-podman-release.yml --ref main -f version=v1.0.19
gh run list --workflow=build-podman-release.yml --limit 5
```

Lihat panduan rilis lengkap di [docs/DEPLOYMENT.md](DEPLOYMENT.md).

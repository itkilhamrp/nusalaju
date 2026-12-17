# Panduan Pengembangan (`DEVELOPMENT.md`)

## Prasyarat Lokal

- **Node.js `>= 22.17`** (disarankan 22 LTS terbaru)
- **pnpm** (`corepack enable` atau `pnpm@10+`)
- Opsional: **PostgreSQL 16–18** (atau `podman compose up -d` menggunakan `compose.yml`) untuk pengujian integrasi
- Opsional: **Go + Google `addlicense`** (`go install github.com/google/addlicense@latest`) untuk manajemen header lisensi

## Menjalankan Aplikasi Lokal

```bash
pnpm install
pnpm dev
```

Secara default aplikasi berjalan dengan `DATA_SOURCE=memory` pada `http://localhost:5173`. Untuk menjalankan lokal terhadap PostgreSQL:

```bash
cp deploy/podman/.env.universal.example .env
# Edit DATABASE_URL & SESSION_SECRET pada .env
pnpm run migrate
pnpm run create-admin -- --email admin@local.test --name "Admin Lokal" --phone 081200000000
pnpm dev
```

## Pengujian & Validasi Kualitas

```bash
pnpm run check             # SvelteKit 3 sync + svelte-check (TypeScript 6)
pnpm run test              # Unit test + Memory repository contract suite
pnpm run test:integration  # Postgres contract + integration suite (wajib DATABASE_URL)
pnpm run i18n:check        # Memastikan kunci id.json & en.json identik
pnpm run license:check     # Memverifikasi header SPDX AGPL-3.0-or-later
pnpm run build             # Build produksi adapter-node
pnpm run build:tools       # Bundle CLI migrate.mjs & create-admin.mjs via esbuild
```

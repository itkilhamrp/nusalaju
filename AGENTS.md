# AGENTS.md — Single Source of Truth (`nusalaju`)

This file is the authoritative engineering contract for AI coding agents and human maintainers working on **Nusalaju (`nusalaju`)**.

## 1. Verified Tech Stack (2026)

- **Runtime:** Node.js `>= 22.17` (verified on `v22.24.0`, runtime container `node:22-alpine`)
- **Package Manager:** `pnpm` ONLY (`packageManager: "pnpm@12.25.1"`, lockfile `pnpm-lock.yaml`, `pnpm-workspace.yaml` with `allowBuilds: { esbuild: true }`). Never use `npm` or `yarn`.
- **Framework:** SvelteKit 3 (`@sveltejs/kit@^3.5.3`) + `@sveltejs/adapter-node@^6.0.7` + Svelte 5 (`^5.61.0`, Runes & Snippets only) + Vite 8 (`^8.4.3`) + TypeScript 6 (`^6.0.3`, `strict: true`).
  - No `svelte.config.js`: all SvelteKit config lives in `vite.config.ts`.
  - No `$lib` alias: use Node subpath import `#lib/*` **with explicit file extensions** (`.ts`, `.svelte`).
  - `tsconfig.json` extends `$app/tsconfig`.
  - Use `$app/env` (`browser`, `dev`, `building`, `version`) and `$app/state` (`page`). Never use removed `$app/stores` or `$app/environment`.
  - Use `refreshAll()` instead of deprecated `invalidateAll()`.
- **UI/UX:** Konsta UI v5 (`konsta@^5.6.0`, locked to `theme="ios"`) + Tailwind CSS v4 (`tailwindcss@^4.3.5`, `@tailwindcss/vite@^4.3.5`) + `@lucide/svelte@^1.91.0`. CSS-first in `src/app.css` (`@import 'tailwindcss';`, `@import 'konsta/svelte/theme.css';`, `@theme { --color-brand-primary: #007AFF; }`). Never use `tailwind.config.js` or `konstaConfig()`.
- **Database & Validation:** `postgres` (`postgres.js@^3.4.11`, parameterized SQL repositories, NO ORM) + `zod@^4.6.7`.
- **Other Runtime Dependencies:** `qrcode@^1.5.4` (server-side SVG QR codes for e-tickets).
- **License & Headers:** `GNU AGPL-3.0-or-later` (`LICENSE` + `"license": "AGPL-3.0-or-later"`) with automated SPDX headers via Google `addlicense` (`-f scripts/license-header.txt`, scripts `pnpm run license:add` and `pnpm run license:check`).

## 2. Anti-Hallucination & Integrity Rules

1. Never guess library APIs, component props, SvelteKit 3 modules, or package versions; always inspect `package.json` and `node_modules` types first.
2. In production (`NODE_ENV=production`), **NEVER** fall back to `memory` dummy data. Startup MUST fail fast if `DATA_SOURCE !== 'postgres'` or `DATABASE_URL`, `SESSION_SECRET`, or `ORIGIN` is missing/invalid.
3. Never leave `// TODO`, `// FIXME`, placeholders, or stubbed functions.
4. Keep `src/` and `deploy/podman/Containerfile` 100% 12-Factor portable: zero hardcoded IPs, hostnames, or credentials.
5. `src/lib/server/config/env.ts` is the **ONLY** module allowed to read `process.env` (CLI scripts import it too).
6. Keep all `.md` documentation 100% synchronized 1-to-1 with actual code, env vars, error codes, routes, scripts, and CI workflow assets.
7. Never claim a verification step passed unless you actually executed it. Report unrunnable steps (e.g., no Podman/PostgreSQL daemon in sandbox) honestly as `SKIPPED` with the reason.

## 3. Folder Boundaries & Naming Conventions

- `src/lib/domain/` — Pure deterministic functions shared by both `memory` and `postgres` repositories (zero DB/IO imports).
- `src/lib/server/config/env.ts` — Zod env validation, `*_FILE` secret fallbacks, and secret redaction.
- `src/lib/server/db/` — `postgres.js` RW (`dbWrite`) & RO (`dbRead`) clients, RO→RW fallback, `withRetry()`.
- `src/lib/server/auth/` — OWASP `crypto.scrypt` (`N=32768, r=8, p=3`, 16-byte random salt, `maxmem: 64 MiB`, `timingSafeEqual`), HMAC-SHA256 sessions, lockout (`5` failures / `15` min), RBAC guards (`requireAuth`, `requireRole`).
- `src/lib/server/repositories/` — Identical TypeScript interfaces (`types.ts`) implemented by `memory/` and `postgres/`.
- `src/lib/server/services/` — Zod input validation, business orchestration, audit logging, upload magic-byte sniffing, 60s expiry sweeper, read-only GitHub update checker.
- `src/lib/components/ui/` — Konsta UI v5 iOS wrappers (`AppShell`, `DataCard`, `ConfirmDialog`, `EmptyState`, `ToastHost`, `LanguageSwitcher`, `SeatMap`, `StatusBadge`, `Pagination`).
- `src/lib/i18n/` — Typed JSON dictionaries (`id.json`, `en.json`) and `t()` helper. Zero hardcoded UI strings.
- Naming: `kebab-case` files/containers/hostnames, `snake_case` SQL tables/columns, `camelCase` TS variables/functions, `PascalCase` Svelte components/TS types, `UPPER_SNAKE_CASE` env vars & error codes. All source code in English.

## 4. PgBouncer Transaction Mode & RW/RO Routing Contract

- `DB_PREPARE=false` by default (`prepare: false` in `postgres.js`) for PgBouncer `pool_mode = transaction`.
- **Forbidden:** session-level `SET`, `LISTEN/NOTIFY`, session advisory locks (`pg_advisory_lock`), `TEMP TABLE`, `WITH HOLD` cursors.
- **Allowed:** transaction-scoped `SELECT ... FOR UPDATE`, `pg_advisory_xact_lock`, `pg_try_advisory_xact_lock`.
- `postgres.js` timeouts (`connect_timeout`, `idle_timeout`, `max_lifetime`) are in **seconds**.
- **MUST use `dbWrite`:** all mutations, seat-selection & `/api/trips/[tripId]/seats`, booking/payment/ticket detail pages, check-in, staff verification queue & booking lookup, session validation, login.
- **MAY use `dbRead` (auto-fallback to `dbWrite`):** trip search list (approximate seat counts), admin dashboard, reports, audit logs, master-data lists.
- **`withRetry()`** (max 3 attempts, short exponential backoff for `ECONNRESET`, `ECONNREFUSED`, PG `57P01`, `57P02`, `57P03`, `25006`, `08006`, `08001`): apply ONLY to reads or whole transactions protected by an `idempotency_key` or natural unique key. Never wrap non-idempotent writes.

## 5. Booking State Machine & Seat-Locking Contract

- Single source of truth: `src/lib/domain/booking-state.ts`. Invalid transitions throw `AppError('BOOKING_STATE_INVALID', 409)`.
- Anti double-booking is enforced by PostgreSQL partial unique index `uq_booking_seats_active ON booking_seats (trip_id, vehicle_seat_id) WHERE status = 'active'`.
- Seat-locking runs inside ONE `READ COMMITTED` transaction on `dbWrite`: validate trip & cutoff against DB `now()` → expire stale holds for trip → compute price server-side from `trip_fares` → insert `bookings` (handle `idempotency_key` conflict by returning existing booking) → insert `booking_seats` in ascending `vehicle_seat_id` order via `INSERT ... SELECT` verifying vehicle ownership & `is_active = true` → rollback all-or-nothing on mismatch or `23505`, returning `SEAT_UNAVAILABLE` with conflicting seat labels.
- Migrations (`migrations/NNN_name.sql`) are strictly additive and idempotent, guarded by `pg_advisory_xact_lock` and SHA-256 checksum verification. Never `DROP`/`TRUNCATE`/destructive `ALTER` in a single release.

## 6. Mandatory Verification Commands

```bash
pnpm run check
pnpm run test
pnpm run i18n:check
pnpm run license:check
pnpm run build
pnpm run build:tools
```

## 7. Known Deviations

1. **License (`GNU AGPL-3.0-or-later` + Google `addlicense` instead of `UNLICENSED`)**: Per the user's explicit instruction overriding Section 1 of the original v3 specification, the project is licensed under `GNU AGPL-3.0-or-later` (`LICENSE` included, `"license": "AGPL-3.0-or-later"` in `package.json`), with SPDX headers managed via Google `addlicense` (`-f scripts/license-header.txt`, since `addlicense -l` only provides built-in flags for `apache`, `bsd`, `mit`, `mpl`).
2. **SvelteKit 3 `$app/env` Module**: SvelteKit 3 (`@sveltejs/kit@3.5.3`) renamed `$app/environment` to `$app/env`; `src/hooks.server.ts` imports `{ building }` from `$app/env`.
3. **pnpm v12 Build Script Approval**: pnpm v12 reads `allowBuilds` from `pnpm-workspace.yaml` instead of `package.json#pnpm.onlyBuiltDependencies`; `pnpm-workspace.yaml` explicitly allows only `esbuild`.
## 8. Modular Isolation & Anti-Regression Contract (UNIX Philosophy)

To prevent accidental regressions ("whack-a-mole" bugs) when future AI agents or contributors modify one feature:

1. **Single-Responsibility Modules**:
   - Landing page sections live as independent components under `src/lib/components/landing/` (`LandingHeroSearch.svelte`, `LandingQuickDateStrip.svelte`, `LandingTripResults.svelte`, `LandingPopularRoutes.svelte`, `LandingModesAndTrust.svelte`, `LandingFaqAndDirectory.svelte`). Never collapse them back into a monolithic `+page.svelte`.
   - Camera QR scanning lives exclusively in `src/lib/components/staff/QrCameraScanner.svelte` (supporting both native `BarcodeDetector` and `jsqr` pure-JS fallback, multi-camera `enumerateDevices()` picker for built-in webcam + external USB cameras, mirror toggle, and QR image file upload fallback).
   - Customer Service (CS) logic is isolated across `src/lib/domain/support.ts`, `src/lib/server/repositories/{memory,postgres}/support.ts`, `src/lib/server/services/support.service.ts`, and routes `/support`, `/support/[ticketCode]`, `/staff/support`, `/staff/support/[ticketCode]`.
2. **Solid Opaque Hover Surfaces (WCAG 2.2 AA Contrast Rule)**:
   - Never apply translucent brand hover backgrounds (`hover:bg-[#0066CC]/5`, `/8`, `/10`) on buttons or pills that sit on colored surfaces (e.g., `#0066CC` E-Boarding Pass headers) or white backgrounds. Always use solid opaque hover surfaces (`hover:bg-[#EFF6FF]` / `hover:bg-[#E8F2FF]` with explicit high-contrast text `hover:text-[#004C99]`).
   - `CopyCodeButton.svelte` supports `variant="surface"` (default on white/slate) and `variant="on-brand"` (mandatory on dark/brand `#0066CC` headers).
3. **Repository Parity & Additive Migrations**:
   - Every new database table (e.g., `migrations/002_support_tickets.sql` for `support_tickets` & `support_messages`) MUST have 100% parity between `MemoryRepository` and `PostgresRepository`.
   - Anti-IDOR ownership checks MUST remain enforced in `support.service.ts` and `hooks.server.ts` (`/support/<ticketCode>` requires login; customers can only read/reply to their own tickets and link their own bookings).
4. **Konsta UI iOS Focus Rings, Mobile Scrollbars & Smart Lazy Loading (`v1.0.11`)**:
   - All global `:focus-visible` rules in `src/app.css` MUST live inside `@layer base` so Tailwind v4 `@layer utilities` remain overridable and form inputs (`input`, `select`, `textarea`) render a single Konsta UI iOS focus ring (`outline: none; border-color: var(--focus-ring); box-shadow: 0 0 0 3px rgba(0, 102, 204, 0.16);`) without double borders/outlines.
   - Keep `html, body { overflow-x: clip; }` and apply `.no-scrollbar` to horizontal swipeable strips (`LandingQuickDateStrip`, `LandingHeroSearch` mode tabs, `StaffShell`, `AdminShell`, `AccountShell`) so native OS scrollbars never appear on mobile.
   - Never statically import heavy optional browser decoders (like `jsqr`); load them on demand via `await import('jsqr')` so routes stay lean and tree-shaken.
   - Preload the LCP hero image (`<link rel="preload" as="image" href="/images/hero-transport.webp" type="image/webp" />` + `fetchpriority="high" decoding="async"`) and use `loading="lazy" decoding="async"` on below-the-fold and payment proof images.
5. **Nusalaju Brand Identity, Traveloka Color Semantics, Inline Help Center & Real-Time SSE CS Chat (`v1.0.12`)**:
   - **Brand Identity**: User-facing brand name is **`Nusalaju`** (`src/lib/components/ui/BrandLogo.svelte`, `static/favicon.svg`, `app.name` in `id.json`/`en.json`). Do NOT rename repository slugs, package names (`nusalaju`), Podman Quadlet service names, or SPDX copyright headers.
   - **Color Semantics (WCAG 2.2 AA)**: Keep Konsta iOS Blue (`#0066CC`) for primary navigation/selection, use Traveloka-inspired Price & Primary Search CTA Orange (`--color-price: #c2410c`, hover `#9a3412`, `5.18:1` contrast on white) for fare/total figures and the hero search button, and keep the 4-column dark navy footer (`--color-footer-navy: #1c2930`). Never revert prices to low-contrast `#F96D01`.
   - **Help Center (`/support`)**: Must render inline searchable/expandable `<details>` FAQ answers sourced from `src/lib/domain/support-faq.ts` with 1-click ticket prefill. Never link Help Center topics back to `/guide#...` redirect loops.
   - **Real-Time CS Chat (SSE + PgBouncer Safety)**: `GET /api/support/[ticketCode]/stream` MUST enforce Auth + Anti-IDOR ownership checks, subscribe to `src/lib/server/realtime/support-hub.ts` for `<10ms` in-process push, and run a lightweight read-only DB sync (`4s` interval) + `20s` heartbeat with leak-free cleanup on `cancel()` / `request.signal.abort`. **NEVER** use PostgreSQL `LISTEN`/`NOTIFY` because production runs PgBouncer in `pool_mode = transaction`. Both `/support/[ticketCode]` and `/staff/support/[ticketCode]` MUST share `src/lib/components/support/SupportChatThread.svelte`.
6. **Real-Time Numeric Phone Input, Zero-Ambiguity POS Cash Counter & Traveloka-Grade Live Chat CS (`v1.0.13`)**:
   - **Numeric-Only Phone Input (`PhoneInput.svelte` + `src/lib/domain/phone.ts`)**: All 5 phone forms (`/staff/counter`, `/trips/[tripId]/book`, `/register`, `/account`, `/admin/users`) MUST use `PhoneInput` which blocks non-numeric input in real time (`keydown`, `input`, `paste`) and enforces `^[0-9]{8,15}$` on both client and server (`booking.service.ts`, `user.service.ts`).
   - **POS Cash Counter (`CashPaymentBox.svelte` + `src/lib/domain/cash-register.ts`)**: `/staff/counter` MUST render required cash-tendered input with Indonesian thousand formatting (`Rp 200.000`), `#C2410C` total accent, **Uang Pas** + realistic IDR quick-pick chips, hard-stop submit button disable when empty or insufficient, and server-side `cashTenderedIdr >= totalIdr` validation. Never revert to ambiguous optional cash labels.
   - **Traveloka-Grade Live Chat CS (`migrations/003_support_live_session.sql`)**:
     - Exclusive agent ownership (anti-collision): `open` tickets cannot be replied to by staff before explicit `claim` (`409 TICKET_NOT_CLAIMED`). While `in_progress`, only `assignedStaffId` may reply; other staff/admin see Read-Only Observer Mode (`409 TICKET_ASSIGNED_TO_OTHER`) and must confirm an explicit `takeover` via `ConfirmDialog`.
     - System timeline events (`message_type = 'system'`) are recorded automatically on claim, takeover, release, resolve, reopen, and close, and pushed live over SSE to all connected clients.
     - Resolution & Closure: Staff marks `resolved` -> customer sees resolution confirmation card (*Ya, Selesai & Tutup* / *Belum, Lanjutkan*). `closed` sessions are immutable read-only transcripts (`409 TICKET_CLOSED` on reply) with 1-time CSAT 1–5 star rating (`409 TICKET_ALREADY_RATED` on repeat) and *Mulai Percakapan Baru* CTA.
7. **CS Session Automation, Two-Party Handover & Closed-State Integrity (`v1.0.14`)**:
   - **1 Active CS Session Per Customer**: Customers may only have 1 active support ticket (`open`, `in_progress`, `resolved`) at a time (`409 ACTIVE_SUPPORT_TICKET_EXISTS` + PostgreSQL partial unique index `uq_support_one_active_per_user` in `migrations/004_support_session_automation.sql`). `/support` shows an Active Session Guard card with live countdown and *Lanjutkan Percakapan Aktif*.
   - **Dual-Layer Auto-Close Sweeper**: `sweeper.service.ts` (30s interval) + lazy expiry in `support.service.ts` auto-close unclaimed `open` tickets after `SUPPORT_QUEUE_TIMEOUT_MINUTES=15` and unconfirmed `resolved` tickets after `SUPPORT_RESOLVE_TIMEOUT_MINUTES=5` with `closedByRole = 'system'`, system timeline message, and SSE broadcast.
   - **Two-Party Agent Takeover**: Observer agents cannot unilaterally hijack active sessions; they must submit `requestTakeover` -> owner clicks `approveTakeover` or `rejectTakeover` (or requester clicks `cancelTakeover`). `admin` may `forceTakeover` only after `SUPPORT_TAKEOVER_ESCALATION_SECONDS=120` unanswered (`409 TAKEOVER_ESCALATION_NOT_READY`).
   - **Closed-State & i18n Integrity**: Closed unassigned tickets render `support.noAgentClosed` (never `support.unassignedLabel`), are excluded from `assignee=unassigned`, block CSAT 1–5 (`assignedStaffId !== null`), and close SSE streams (`isArchived`). `scripts/i18n-check.ts` enforces that parameterized `t()` calls always receive parameter objects.

8. **CS Attribution History, Requeue SLA Reset & State Machine Guards (`v1.0.15`)**:
   - `migrations/005_support_attribution_and_requeue.sql` adds `first_claimed_at`, `last_handled_by_staff_id`, and `queued_at` (re-indexing `idx_support_tickets_queue_timeout` on `queued_at`).
   - `getSupportAssignmentDisplayState()` in `src/lib/domain/support-lifecycle.ts` is the single source of truth for all 6 assignment/closure states (`active_assigned`, `queued_new`, `queued_returned`, `closed_assigned`, `closed_after_release`, `closed_never_claimed`).
   - `releaseSupportTicket` resets `queuedAt = now`, preserves `lastHandledByStaffId` and `firstClaimedAt`, and is idempotent.
   - `canRateSupportTicket()` checks `assignedStaffId ?? lastHandledByStaffId`; self-claim/self-takeover is blocked with `403 SUPPORT_SELF_CLAIM_FORBIDDEN`; non-admin staff cannot close unclaimed tickets (`409 TICKET_NOT_CLAIMED`).

9. **Authentic Hero Slideshow, Lighthouse SEO & CS Swarm Hardening (`v1.0.16`)**:
   - Homepage (`/`) uses a full-bleed `<main>` layout with 4 authentic non-AI Wikimedia Commons photographs (`static/images/hero/slide-{1..4}-{768,1600}.webp`, attributed in `ATTRIBUTION.md`). Only Slide 1 uses `fetchpriority="high"` + responsive `imagesrcset` preload; Slides 2–4 use `loading="lazy" fetchpriority="low"`.
   - SEO endpoints: `static/robots.txt`, dynamic `src/routes/sitemap.xml/+server.ts`, and dynamic `<html lang>` via `transformPageChunk` in `src/hooks.server.ts`.
   - CS Live Chat hardening: `reopenSupportTicketService` enforces agent ownership (`CS-1`), `addSupportMessage` resets `queuedAt` when reopening unassigned `resolved` tickets (`CS-2`), `cancelTakeoverService` blocks `closed` tickets (`CS-3`), `startSweeper(30_000)` (`CS-4`), SSE `syncInFlight` guard + auto-stop on closed+rated tickets (`CS-5`), and `MAX_LISTENERS_PER_TICKET = 50` in `support-hub.ts` (`CS-6`).
10. **Super Admin Root System Console & Separation of Duties (`v1.0.17`)**:
    - Dedicated `super_admin` role (`migrations/006_super_admin_role.sql`, demo `superadmin@demo.test`) isolated to `/super-admin/*` and `/api/super-admin/*` (strict `403` for non-`super_admin`), focusing on infrastructure (Database Read-Only SQL Inspector, Live HTTP Traffic Telemetry, Zero-RCE Allowlisted Diagnostic Shell, Global Session Revocation, Role Governance, Security Audit) without counter/check-in operational clutter.
    - Anti-privilege-escalation in `user.service.ts` blocks operational `admin` from creating/modifying/resetting `super_admin` accounts (`403`) and enforces `LAST_SUPER_ADMIN` (`409`).
11. **Traveloka Full-Bleed `/search` Fix & Super Admin Pro (`v1.0.18`)**:
    - `AppShell.svelte` renders full-bleed `<main>` on both `/` and `/search` (0px layout shift); `LandingHeroSearch.svelte` removes all slideshow indicators/pause controls and uses Traveloka-style connected mode tabs.
    - Super Admin adds `/super-admin/security` (Maintenance Mode `503` with safe Super Admin bypass + live Rate-Limiter bucket inspection/clearing), PostgreSQL `pg_stat_activity` + Live Probe + SQL CSV/JSON export, inline password reset & safe `revokeAllOtherSessions` (`locals.sessionId` protected), `/api/super-admin/audit/export` (OWASP CSV Injection sanitized), traffic error filtering/reset, and 4 new Zero-RCE Shell commands (`ratelimit`, `maintenance`, `probe`, `routes`).
12. **Full Documentation Sync, Podman Release + `gh` CLI & `super_admin` Bootstrap (`v1.0.25`)**:
    - All 15 `.md` files are synchronized 1-to-1 with actual routes, 6 migrations (`001`–`006`), 34 `AppError` codes, `env.ts` (`BODY_SIZE_LIMIT=6M`, `DATA_DIR/payment-proofs`, `SUPPORT_*`), and `.github/workflows/build-podman-release.yml` (`gh workflow run`, `gh run watch`, `gh release download`).
    - `scripts/create-admin.ts` supports `--role admin|super_admin` (plus interactive prompt) while explicitly rejecting `--password` in CLI argv.
13. **Separated `CHANGELOG.md`, Automated GitHub Release Notes & Full `nusalaju` Unification (`v1.0.25`)**:
    - Release history lives in `CHANGELOG.md` (Keep a Changelog 1.1.0); `.github/workflows/build-podman-release.yml` extracts the matching version via `scripts/extract-changelog.mjs` and publishes it with `--notes-file`.
    - Unified package name (`nusalaju`), Quadlet unit (`deploy/podman/nusalaju.container`), server paths (`/etc/nusalaju/app.env`, `/var/lib/nusalaju/data/payment-proofs`), OCI release assets (`nusalaju-vX.Y.Z.oci.tar.gz`), and `Nusalaju Contributors` SPDX headers while preserving immutable `migrations/001`–`006_*.sql` checksums.

# DineLedger — Multi-Tenant Restaurant SaaS (Local Build)

Fresh, production-grade implementation of a multi-tenant Restaurant SaaS built strictly against [`doc/PRD.md`](doc/PRD.md), [`doc/TRD.md`](doc/TRD.md), [`doc/DESIGN.md`](doc/DESIGN.md), [`doc/TASKS.md`](doc/TASKS.md), [`doc/AGENTS.md`](doc/AGENTS.md), and reconciled learnings in [`doc/DECISIONS.md`](doc/DECISIONS.md).

Sample demo tenant: **Tamra** (*Modern Indian Kitchen · Sample Demo* on `demo.localhost` — zero fabricated ratings, review counts, urgency badges, or fake struck-through prices).

## What Is Included (Stage 1)
- **Public editorial site** (`/`, `/menu`, `/gallery`, `/about`, `/visit`, `/privacy`, `/terms`, `/sitemap.xml`, `/robots.txt`, 404) — dynamic per-host branding/theme, server-side WCAG `4.5:1` contrast validation, subsetted self-hosted `Lora Display` (`21.1 KB` WOFF2), FSSAI shape+color+label veg/non-veg/egg marks, JS-off readable menu, live active campaign terms.
- **Customer rewards** (`/rewards/login`, `/rewards/change-pin`, `/rewards`) — 6-digit PIN + forced first-login change, visit progress, days left, locked cycle spend, rotating 6-char `redeemCode`, paid visit history.
- **Staff counter utility** (`/staff`, `/staff/bills`, `/staff/lookup`, `/staff/today`) — `<30s` 3-item billing, `localStorage` draft with `Saved` / `Not saved` indicator, non-optimistic `Mark paid`, one-time temporary PIN with `wa.me` + Copy fallback, open-bills screen, customer lookup (never exposes `redeemCode`).
- **Owner dashboard** (`/owner`, `/owner/menu`, `/owner/customers`, `/owner/bills`, `/owner/rewards`, `/owner/staff`, `/owner/site`, `/owner/audit`, `/owner/exports`) — IST analytics with pure CSS bars (zero chart library), Pilot KPIs (`PRD §7`), *Sales, not profit* label, CSV/TSV bulk menu paste with mandatory preview and inline diet picker, cursor pagination beyond 100 customers, top 3 dishes per customer, owner-only void reversal with reason, signed Cloudinary uploads with rights confirmation, formula-escaped streamed CSV exports (available even while suspended).
- **Platform Admin console** (`/admin`, `/admin/login` on `PLATFORM_DOMAIN` only) — TOTP 2FA, restaurant onboarding, unique-UTR UPI payment logging, manual suspend/resume with idempotent loyalty deadline extension.

## Local Setup
1. Start local MongoDB 8 single-node replica set (`rs0`):
   ```bash
   docker compose up -d mongo
   ```
2. Copy `.env.example` to `.env.local` and fill local secrets (`MONGODB_URI`, `AUTH_SECRET`, `PLATFORM_DOMAIN`).
3. Sync indexes and seed the **Tamra** sample restaurant:
   ```bash
   npm run db:sync-indexes
   DEMO_OWNER_PASSWORD="YourLocalOwnerPass123" DEMO_STAFF_PASSWORD="YourLocalStaffPass123" npm run db:seed-demo
   ```
4. Create a local platform admin (prints one-time password + TOTP setup URI):
   ```bash
   npm run db:create-admin -- --name "Ops Admin" --phone 9999900001
   ```
5. Run development server: `npm run dev` (visit `http://demo.localhost:3000` and `http://admin.localhost:3000/admin/login`).

## Verification Commands
```bash
npm run typecheck
npm run lint
npm test
TEST_MONGODB_URI="mongodb://127.0.0.1:27027/?replicaSet=rs0" npm run test:int
npm run build
npm run test:e2e
```

## Deferred to Cloud Deploy Phase (T9)
- MongoDB Atlas Free multi-document transaction proof + least-privilege DB user
- Render $7 production instance deploy + verified proxy hop count for `getClientIp`
- Live Cloudinary credentials + end-to-end live upload check
- Sentry DSN & two-person alerts
- Custom domains + DNS records + DPDP privacy notice legal review
- Encrypted backup / restore drill, k6 local load test, real 1 GB RAM Android phone test

# Decisions Log (Restaurant SaaS — Local Build)

Date: 2026-12-29 · Locked before T0 implementation.
These decisions resolve open questions and minor conflicts across `PRD.md`, `TRD.md`, `DESIGN.md`, `TASKS.md`, and `AGENTS.md` without modifying the original specs.

## 1. Fresh Start & Scope
- **Fresh codebase:** No existing source code was carried over. Even though `doc/TASKS.md` marks sandbox checks `[x]`, every task from **T0 onward** is built and verified fresh in this repository.
- **Delivery target for this phase:** Complete local working app, unit/integration/isolation/concurrency/E2E tests, Playwright screenshots (`360x800`, `390x844`, `1600x900`), production build, bundle budget check, and Git commit/push readiness for GitHub. **Cloud deployment (Render, Atlas prod, Cloudinary prod, Sentry prod, custom domains) is deferred** to a later phase.
- **Sample showcase restaurant (honest demo):** Build one realistic, clearly labeled **sample** boutique Indian restaurant — **`Tamra`** (*Modern Indian Kitchen · Sample Demo*, editable from Owner Settings / Platform Admin) — so owners see a stylish, editorial live pitch and can be onboarded onto their own tenant/domain when they agree. Working SaaS label: **`DineLedger`** (replaceable at T9).
  - Zero fabricated ratings, review counts, countdowns, urgency badges, or fake struck-through prices.
  - All demo photos either original/generated assets with recorded rights or clean typographic fallbacks (never another dish's photo).
  - Clear non-intrusive `"Sample demo data"` notice in footer/docs where appropriate (never cluttering the design).

## 2. Resolved Spec Conflicts

### 2.1 Offer Banner (`TRD.md 7` vs `DESIGN.md 9`)
- **Decision:** Structured editorial offer card with **optional framed image** (side-by-side split on desktop, crisp top thumbnail `16:9` on mobile — **never** faded text overlaid on busy photography). When no image is uploaded, renders as a sharp typographic burgundy/cream card with gold accent tag (dark text on `#F2B705`).
- Manual horizontal swipe only (CSS scroll-snap), zero autoplay, zero countdowns, max 5 offers.
- Active window (`startsOn`..`endsOn`) evaluated strictly in `Asia/Kolkata` via `lib/time`.
- Explicit honesty caption: *"Shown at counter only — no automatic billing discount."*

### 2.2 Bulk Menu Paste (`PRD.md 4.2` + `P1`)
- **Decision:** Accept CSV **or tab-separated** lines (for direct Excel / Google Sheets copy-paste) with header optional:
  - `category, item, price` (3 columns)
  - `category, item, price, diet` (4 columns: `veg` | `non-veg` | `egg`, case-insensitive aliases normalized)
  - `category, item, price, diet, description` (5 columns)
- Max 200 rows per paste.
- **Two-step mandatory preview (`dryRun: true` first):**
  - Parses rupees into integer paise (`₹` symbol, commas, whitespace tolerated; rejects negative, zero, non-finite, or >2 decimal places).
  - **Never silently guesses `diet`:** rows missing `diet` appear flagged with an explicit inline picker (`Veg` / `Non-veg` / `Egg`) in the preview table; `Save all` stays disabled until every row is either fixed/assigned or excluded.
  - Shows row-level errors, intra-paste duplicate detection, collision warnings against existing active menu items, and analytics summary (`Ready`, `Needs diet`, `Warnings`, `Errors`, `New categories`).
  - Commit (`dryRun: false`) runs **all-or-nothing** in a single MongoDB transaction with an idempotency key.

### 2.3 Void on Visit #1 & Loyalty Reversal (`PRD.md 4.4` + `TRD.md 8`)
- **Decision:** Deterministic single-transaction reversal on `POST /api/v1/bills/{id}/void` (owner only, reason required):
  1. Require idempotency key and bill status `paid` (reject `open` / `voided` with `409`).
  2. Reverse customer counters (`paidCount -= 1`, `spendPaise -= bill.totalPaise`, floored at 0) when `customerId` is attached.
  3. If the bill stamped an enrollment:
     - Remove the matching visit entry and subtract its `paidPaise` from `enrollment.spendPaise`.
     - If `enrollment.visits.length === 0` (**Visit #1 voided**), **delete the empty enrollment** (never leave a 0-visit `active` enrollment blocking the partial unique index).
     - If the enrollment had `completed` and generated a reward:
       - If that reward is `unlocked`, set it to `revoked` and reopen the enrollment to `active` **only if no newer active enrollment exists** (else leave completed and audit-flag `NEWER_CYCLE_EXISTS`).
       - If that reward is already `redeemed`, keep the reward redeemed and audit-flag `REWARD_ALREADY_REDEEMED`.
     - Recompute `customer.lastStampedAt` and `customer.lastPaidAt` strictly from remaining non-voided paid bills.
  4. If the voided bill **redeemed** a reward: restore the reward to `unlocked` (clearing `redeemedBillId`) if `expiresAt > now`, else leave expired/flagged `REWARD_EXPIRED_ON_VOID`.
  5. Record append-only audit entry with `before`, `after`, `reason`, `flags[]`, and `requestId`.

### 2.4 Analytics Guardrails (`PRD.md 4.6` & `PRD.md 7`)
- All date buckets, business dates, and hour bins use `Asia/Kolkata` (`lib/time`).
- **MoM comparison:** Month-to-date (1st to today IST) vs same day-count window in previous month (clamped to prev month's last day).
- Voided bills strictly excluded from sales, bill counts, AOV, item rankings, and busiest hours.
- **Worst-selling items:** Excludes archived items; separates newly added active items (< 7 days old) from established `0 sold` items.
- **Pilot KPIs (`PRD.md 7`) built into owner overview:** Phone capture rate (`%`), 30-day returning member rate (`%`), reward redemption rate, total discount given.
- Zero third-party analytics/tracking scripts (privacy-first, DPDP-friendly, 0 KB JS cost).

### 2.5 Dual Visual System & Anti-AI Craft (`DESIGN.md`)
- Public & Customer: Warm Editorial (`#8E1230` burgundy, `#FBF6EE` cream, `#F2B705` gold ONLY as dark-text fill `#1C1917` or text on dark; never gold text on cream).
- Server-side WCAG `4.5:1` contrast check enforced inside `PUT /api/v1/settings/site`.
- Subsetted display font WOFF2 (`<= 30 KB`, `font-display: swap`) including `₹` (U+20B9) or clean fallback paired with `tabular-nums`.
- Staff, Owner, Platform Admin: Calm, plain, high-contrast system-font utility screens, zero decorative blur/animation.
- Pure CSS bars for charts; zero chart/animation/client-state libraries on customer/staff routes.

## 3. T0 Proof Learnings (2026-12-29)
- **Pinned `mongodb@7.9.1`** (not `8.0.0`) so `mongoose@9.13.7` (`mongodb: ~7.9`) and `better-auth@1.7.32` (`peer: ^6 || ^7`) share one driver instance.
- **Better Auth + MongoDB 8 transactions:** `@better-auth/mongo-adapter` stores `userId` as `ObjectId` and runs `signUpEmail` in a transaction. Collections (`user`, `account`, `session`, `verification`) **must be pre-created in `sync-indexes`** to avoid MongoDB `WriteConflict` code 112 (`"catalog changes"`).
- **Staff customer-account provisioning:** Must set `autoSignIn: false` inside `emailAndPassword` so server-side customer creation never mints an unintended live session cookie/row.
- **JS Budget (`measure-budget.mjs`):** Exclude `<script noModule>` legacy polyfill (`38.6 KB gzip`), matching real modern browser downloads (`133.3 KB gzip` baseline, `36.7 KB` headroom under `170 KB`).
- **Local MongoDB test strategy:** Docker `mongo:8` single-node `rs0` replica set on `127.0.0.1:27027` (`TEST_MONGODB_URI=mongodb://127.0.0.1:27027/?replicaSet=rs0`) avoids the `881.7 MB` `mongodb-memory-server` binary download and matches TRD local Compose.

## 4. Mezora Handoff Reconciliation (2026-12-29)
- **No repo swap:** Only the summary handoff markdown was shared (no `mezora-admin.zip` attached). Continuing cleanly on our green T0–T4 codebase with working brand **`DineLedger`** and sample restaurant **`Tamra`** (*Modern Indian Kitchen · Sample Demo*).
- **2 real fixes immediately applied from handoff findings:**
  1. **Removed global `mongoose.set("sanitizeFilter", true)`** in `src/platform/db.ts` (supersedes `TRD.md §6` wording) because Mongoose 9 breaks internal `$gt`/`$lt`/`$in` queries. Strict Zod `z.strictObject`, explicit field mapping, and `tenantPlugin` rejecting non-ObjectId `restaurantId` remain the active defenses.
  2. **Made login lockout atomic** in `src/platform/authState.ts` (`findOneAndUpdate` with `$inc` + conditional `{ failedAttempts: { $gte: 5 } }` lock flip) to close parallel brute-force race windows.
- **Session store:** Confirmed aligned with `TRD.md` (we use Better Auth native MongoDB database sessions, NOT a custom session store).
- **Mandatory checklists carried into T5–T8 (from handoff gaps):**
  - T5: Header, footer, `<title>`, and CSS theme variables MUST come dynamically from the Host tenant (never hard-coded `"DineLedger"` / `"Mezora"`). Include `/`, `/menu`, `/gallery`, `/about`, `/visit`, `/privacy`, `/terms`, `robots.ts`, `not-found.tsx`, and **`sitemap.ts` with full tenant origin URLs** (not relative paths!).
  - T6: Payment idempotency key hash **MUST include `billId`** inside both route and payload so reusing a key across bills returns `422`.
  - T6/T8: Staff **open-bills screen**; owner **logo & photo upload**, colors, opening hours, offers, category rename/reorder, customer profile with **top 3 items**, cursor pagination **beyond 100**.
  - T5/T8: Real **Playwright browser walkthrough** of every role (`test:e2e` replaces placeholder!).

## 5. Environment Notes
- Local machine: Node `v24.19.0`, npm `11.17.0`, Git `2.47.0`, Docker `29.7.2` (`gh` CLI not installed — GitHub push via `git remote add origin ... && git push`).
- External agent skills (fetched for reference into `.agents/skills/`, excluded from Git commit to keep repo licensing clean — sources listed in `.agents/SOURCES.md`).

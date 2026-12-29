# TRD: technical design

Version 2.0 · 27 December 2026. Product rules are in [PRD.md](PRD.md). Where this file and another differ on a technical point, this file wins. Performance and capacity figures are **targets or assumptions** until measured. Provider limits were checked on 26–27 December 2026 and must be rechecked before launch.

## 1. Decisions

| Area | Decision |
|---|---|
| Shape | Modular monolith, one app and one database for all restaurants |
| App | Next.js App Router, React, TypeScript strict (6.0; lint tooling does not yet support 7), Node LTS, npm, versions pinned |
| Database | MongoDB Atlas + Mongoose (Singapore if offered) |
| Hosting | Render Hobby workspace, Docker, Singapore. Free while building; 0.5 CPU / 512 MB ($7) before live billing |
| Images | Cloudinary |
| Auth | Better Auth, username plugin, database sessions (subject to T0) |
| Hashing | `@node-rs/argon2`, Argon2id |
| Validation | Zod, strict objects |
| UI | Tailwind, shadcn/ui |
| Rate limits | `rate-limiter-flexible`, MongoDB store |
| Logs / errors | Pino, Sentry (server first) |
| Tests | Vitest, mongodb-memory-server (replica set), Playwright, k6 |

All writes go through versioned route handlers, not Server Actions. Server Components call services directly for reads.

Not used in version 1: Redis, queues, microservices, service worker, payment gateway, OTP, GraphQL, client state libraries, chart libraries on customer or staff pages, persistent disks.

## 2. Architecture

```
 Browser (customer / staff / owner / platform admin)
        | HTTPS, restaurant domain or platform domain
   Render edge + TLS
        |
 +-----------------------------------------------+
 | Next.js in Docker (stateless)                 |
 |  proxy.ts: request id, CSP nonce, headers     |
 |  pages (server components)   /api/v1          |
 |  guard: tenant, session, role, limit, input   |
 |  modules: restaurant menu billing loyalty     |
 |           customers reports ordering          |
 |  platform: db auth audit ratelimit images     |
 +-----------------------------------------------+
     |                |                 |
 MongoDB Atlas    Cloudinary         Sentry
```

`proxy.ts` sets headers only. It does no database work and is not an authorization layer.

## 3. Structure and boundaries

```
src/
  app/
    (site)/       /, /menu, /gallery, /about, /visit, /privacy, /terms
    (customer)/   /rewards, /rewards/login, /rewards/change-pin
    (staff)/staff/
    (owner)/owner/
    (platform)/admin/
    api/v1/       route handlers
    api/health, api/ready
    sitemap.ts, robots.ts, not-found.tsx
  modules/<name>/ index.ts, service.ts, repo.ts, model.ts, schema.ts, *.test.ts
  platform/       db, tenant, auth, guard, ratelimit, audit, idempotency, images, logger, env
  ui/             components, tokens
  lib/            money, time, phone, csv (pure functions)
scripts/          seed, create-restaurant, sync-indexes, backup, restore-check
```

| Module | Owns | May call | Must not |
|---|---|---|---|
| restaurant | tenant, domains, theme, site content | platform | read other modules' data |
| menu | items, availability, images | restaurant | price bills |
| billing | bills, totals, pay, void | menu, loyalty, customers | compute rewards |
| loyalty | campaigns, cycles, rewards | customers | edit bills |
| customers | customer records, accounts, PIN flows | auth | compute rewards |
| reports | summaries, exports | other modules' read functions | write |
| ordering (stage 2) | tables, sessions, orders | menu, billing | mark bills paid |

Lint enforces: routes import services through `modules/<name>/index.ts`; only `repo.ts` imports models; `lib` imports nothing from `modules`.

## 4. Request pipeline and multi-tenancy

One guard wraps every route handler:

1. Attach request ID; return it as `x-request-id`.
2. Resolve the tenant from the `Host` header. Unknown host: 404. Cache the mapping 60 s in memory.
3. For writes: require `Content-Type: application/json` and an `Origin` matching the host.
4. Unless the route is declared public: load the session; its `restaurantId` must equal the tenant's.
5. Check the role. Deny by default.
6. Rate limit.
7. Parse body and query with a strict Zod schema.
8. Call the service with `{restaurantId, userId, role, requestId}`.
9. Map errors to the error envelope.

Exceptions: `/api/health` and `/api/ready` skip the guard. Platform routes use a separate guard that accepts only `PLATFORM_DOMAIN` and the platform admin role.

Server-rendered pages use the same tenant, session and role helpers. A page check never replaces the API check.

**Isolation rules**
- `restaurantId` never comes from the client.
- The first boundary is explicit: every repository function takes `restaurantId` as a required argument and puts it in the query. The Mongoose plugin is a second line of defence, never the only one. MongoDB has no row-level security.
- Every tenant model uses a Mongoose plugin that throws if a find, count, update or delete filter lacks `restaurantId`. Aggregations start with `$match` on it.
- Look up by `{_id, restaurantId}`. Another tenant's record returns 404.
- Cache keys, image folders, rate-limit keys, idempotency keys and logs include `restaurantId`.
- Exempt from the plugin: `restaurants`, `rateLimits` and auth collections, reachable only through `platform/`.
- A route registry test fails if a route lacks isolation and role tests.

Local development uses hosts such as `demo.localhost`.

## 5. Authentication

Usernames are unique across the database, so the server builds them from the 10-digit phone number:

| Account | Username |
|---|---|
| Customer | `c_{restaurantId}_{phone10}` |
| Staff and owner | `s_{restaurantId}_{phone10}` |
| Platform admin | `p_{phone10}` |

Set `maxUsernameLength` to 40 (tenant usernames are 37 characters; the library default is 30). Email is `{username}@users.invalid`. `restaurantId`, `role` and `mustChangeSecret` are server-only fields.

Better Auth public sign-up, sign-in, username-availability and username-change endpoints are disabled. Our routes build the username server-side and call Better Auth.

| Setting | Value |
|---|---|
| Customer secret | exactly 6 digits |
| Staff, owner, admin password | 10 characters minimum |
| Argon2id | 19 MiB, 2 iterations, parallelism 1; at most 4 hashes at once |
| Lockout | 5 failures: 15 min; again within 24 h: 1 h |
| Login IP limit | 30 per 10 min |
| Cookies | httpOnly, Secure, SameSite=Lax |
| Session length | customer 30 days, staff 12 h, owner 7 days, admin 12 h |
| Temporary secret | expires in 72 h; only the change page works until changed |
| Revocation | all sessions on reset, change or removal |
| Platform admin | TOTP second factor required |

Failure messages never reveal whether an account exists. Staff and owners can be unlocked or reset by the owner; an owner by the platform admin. Staff may unlock a locked customer.

**Temporary secrets**
- Returned once, in the response that creates them, with a `wa.me` link.
- **Never stored in plain text**: not in logs, audit entries or idempotency records. A replayed request returns `secretAlreadyIssued: true`.
- Accounts are created **after** the billing transaction commits. If creation fails, the stamp stays and staff can use "Create login" for a customer who has no account.
- If an issued PIN is lost or expired, only the owner can reset it.

Permissions follow the table in PRD section 2.

## 6. Security controls

| Risk | Control |
|---|---|
| NoSQL injection | Strict Zod types, `sanitizeFilter`, never pass request objects to queries |
| Mass assignment | Map named fields; never accept role, tenant, totals or status |
| IDOR | Tenant-scoped lookups; customers query only by their session |
| Price tampering | Client sends item ID and quantity; server reads prices |
| XSS | No raw HTML; nonce-based CSP |
| CSRF | SameSite=Lax, Origin check, JSON only |
| CORS | No cross-origin headers |
| Headers | HSTS, nosniff, `Referrer-Policy: strict-origin-when-cross-origin`, `frame-ancestors 'none'`, restrictive Permissions-Policy |
| Oversized input | 100 KB body limit; length limits in every schema |
| CSV injection | Prefix cells starting `= + - @`, tab or CR |
| Secrets | Environment only, validated at boot, separate per environment |
| Supply chain | Lockfile, pinned versions, audit and secret scan in CI |
| Client IP | One helper reads the proxy header; verify on Render that clients cannot spoof it |

**Images.** Server signs uploads into `{env}/{restaurantId}/menu` or `/site`; JPEG, PNG, WebP only, with a size limit. After upload, verify the asset through the Cloudinary API before saving public ID, width, height and bytes. Delete only after an ownership check, with cache invalidation. Serve widths 320, 640 and 960 with automatic format and quality.

**Audit log (append only):** login failures and lockouts, pay, void, stamp, redeem, PIN reset, account changes, campaign and site changes, exports, domain changes. Fields: `restaurantId, actorId, role, action, targetId, before, after, requestId, at`. Mask phone numbers in application logs. Never log secrets, cookies or request bodies.

## 7. Data model

Money is integer paise. Rates are basis points (600 = 6%). Times are UTC; `businessDate` is `YYYY-MM-DD` in `Asia/Kolkata`. Phone is stored as E.164 (`+91XXXXXXXXXX`). Tenant collections have `restaurantId`, `createdAt`, `updatedAt`.

| Collection | Fields | Indexes |
|---|---|---|
| restaurants | name, domains[], status active/suspended, plan, paidUntil, graceDays, suspendedAt?, theme{preset, primary, accent}, sections{}, content{story, address, mapUrl, phone, whatsapp}, hours[{day, open, close}], offers[{title, text, image, startsOn, endsOn}] ( max 5), reviewUrl, logo, hero, gallery[] (max 24) | unique `domains` |
| menuCategories | name, sort, archived | unique `{restaurantId, name}` |
| payments | amountPaise, utr, paidOn, periodEnd, recordedBy (platform module only) | unique `utr`; `{restaurantId, paidOn}` |
| menuItems | categoryId, name, description, pricePaise, diet, featured, available, archived, image, sort | `{restaurantId, archived, categoryId, sort}` |
| customers | phone, name, authUserId?, lastPaidAt, lastStampedAt, redeemCode, paidCount, spendPaise | unique `{restaurantId, phone}`; `{restaurantId, lastPaidAt, _id}` |
| campaigns | version, visitsRequired, cycleDays, rateBps, capPaise, floorPaise, rewardValidDays, minBillPaise, minRedeemMultiplier, active | unique `{restaurantId}` where active |
| enrollments | customerId, rules (copy), startedAt, expiresAt, status active/completed/expired, visits[{billId, paidPaise, at}], spendPaise | unique `{restaurantId, customerId}` where active |
| rewards | customerId, enrollmentId, amountPaise, minBillPaise, status unlocked/redeemed/revoked, expiresAt, redeemedBillId | unique `{restaurantId, enrollmentId}`; `{restaurantId, customerId, status}` |
| bills | number, tableLabel?, status open/paid/voided, items[{itemId, name, unitPaise, qty}], subtotalPaise, discountPaise, totalPaise, customerId?, rewardId?, stampEnrollmentId?, businessDate?, paidAt?, createdBy, version | unique `{restaurantId, number}`; `{restaurantId, status, createdAt}`; `{restaurantId, businessDate}`; `{restaurantId, customerId, paidAt}` |
| counters | name, value | unique `{restaurantId, name}` |
| idempotencyKeys | route, key, requestHash, response (no secrets), expiresAt | unique `{restaurantId, key}`; TTL |
| auditLogs | section 6 | `{restaurantId, createdAt}` |
| rateLimits | library managed | TTL |
| tables (stage 2) | label, qrTokenHash | unique `qrTokenHash` |
| tableSessions (stage 2) | tableId, secretHash, deviceHash, active, expiresAt, closedAt | `{restaurantId, tableId, active}`; TTL |
| orders (stage 2) | tableId, sessionId, items (copied), status, prepMinutes?, billId?, flags[] | `{restaurantId, status, createdAt}` |

Limits: quantity 1 to 99, 100 lines per bill. Campaign limits are in PRD 4.4. Expiry is evaluated when read; no background job is required. Updating rules deactivates the old campaign and inserts a new version in one transaction. With no active campaign, nothing is stamped.

## 8. Integrity and concurrency

**Idempotency.** Bill creation, pay, void, stamp, order creation and PIN reset need an `Idempotency-Key` header (UUID, reused on retry). The key is written inside the same transaction. Same key and body returns the stored response; a different body returns 422.

**Transactions.** Use `withTransaction`. The callback can be retried, so no external calls, messages or logs inside it.

**Pay bill, one transaction**
1. Claim the idempotency key.
2. Load the open bill with the expected `version`, else 409.
3. Recalculate totals from the copied item prices.
4. If redeeming: change the reward from unlocked to redeemed only if it belongs to the customer, is unexpired, the subtotal meets `minBillPaise` and the code matches. Then set a new code.
5. Discount = reward amount, never more than the subtotal.
6. Mark paid with `paidAt` and `businessDate`; close that table's sessions (stage 2).
7. Stamp if eligible; update customer counters.
8. Write audit entries.

**Stamp** is eligible when a customer is attached, `totalPaise ≥ minBillPaise`, and the bill's `paidAt` is at least 3 hours after `lastStampedAt` (or it is empty). Expire an overdue cycle, create one if none is active, push the visit, add spend. On reaching the required visits, create one reward and mark the cycle completed.

A customer can be attached to a paid bill once, on the same business day.

**Void (owner, reason required).** Reverse customer counters, the visit and its spend; recompute `lastStampedAt`. If that cycle's reward is unlocked, revoke it and reopen the cycle when no newer one exists. If redeemed, keep it and flag the audit entry. If the voided bill redeemed a reward, restore it if unexpired.

**Redeem code:** 6 characters from an unambiguous alphabet, shown only to the logged-in customer.

**Race tests required:** two staff paying one bill; two redemptions of one reward; two first stamps for one customer; double tap on a slow network; rule change during payment.

## 9. API

Base `/api/v1`. JSON; money in paise. Lists take `?cursor=&limit=` (default 25, max 100). Errors: `{error:{code, message, requestId, fields?}}`.

Codes: `VALIDATION` 400, `UNAUTHENTICATED` 401, `FORBIDDEN` 403, `NOT_FOUND` 404, `CONFLICT` 409, `SUSPENDED` 403, `IDEMPOTENCY_MISMATCH` 422, `LOCKED` 423, `RATE_LIMITED` 429, `INTERNAL` 500.

| Method and path | Role | Request | Result |
|---|---|---|---|
| POST /auth/customer/login | public | phone, pin | session, mustChange |
| POST /auth/customer/change-pin | customer | currentPin, newPin | ok |
| POST /auth/staff/login | public | phone, password | session, role, mustChange |
| POST /auth/staff/change-password | staff, owner | current, new | ok |
| POST /auth/logout | any | none | ok |
| GET /menu | public | | available items by category |
| GET /menu/items | owner, staff | cursor | items |
| GET, POST /menu/categories; PATCH /menu/categories/{id} | owner | name, sort, archived | categories |
| POST /menu/items/bulk | owner | rows (max 200), dryRun | preview or created items; all or nothing |
| POST /menu/items | owner | name, categoryId, pricePaise, description?, image? | item |
| PATCH /menu/items/{id} | owner | changed fields | item |
| GET /bills?status=open | staff, owner | cursor | bills |
| POST /bills | staff, owner | items[{itemId, qty}], tableLabel? | bill |
| PATCH /bills/{id} | staff, owner | items, tableLabel?, version | bill |
| POST /bills/{id}/pay | staff, owner | version, customer?{phone, name}, rewardId?, redeemCode? | bill, progress, temporaryPin? |
| POST /bills/{id}/customer | staff, owner | phone, name | progress, temporaryPin? |
| POST /bills/{id}/void | owner | reason | bill |
| POST /customers/lookup | staff, owner | phone | name, progress, usable rewards, hasLogin |
| POST /customers/{id}/create-login | staff, owner | none; only if no account | temporaryPin, waLink |
| POST /customers/{id}/reset-pin | owner | | temporaryPin, waLink |
| POST /customers/{id}/unlock | staff, owner | | ok |
| GET /me/rewards | customer | | progress, days left, rewards, redeemCode |
| GET /me/history | customer | cursor | own paid bills |
| GET /customers, /customers/{id} | owner | search, inactiveDays, cursor | list; profile with top 3 items |
| GET /reports/{summary, sales, items, rewards} | owner | from, to (≤366 days) | aggregates |
| GET /reports/today | staff, owner | | bill count and total |
| GET /audit | owner | cursor | entries |
| GET /exports/{bills, daily, customers}.csv | owner | from, to | streamed CSV |
| PUT /settings/campaign | owner | rules | new version |
| PUT /settings/site | owner | theme, sections, content, hours, offers, reviewUrl | site |
| POST /staff, PATCH /staff/{id} | owner | name, phone, active | staff, temporaryPassword? |
| POST /staff/{id}/reset-password | owner | | temporaryPassword |
| POST /uploads/sign, /uploads/complete | owner | kind; publicId | signature; asset |
| POST /admin/restaurants | platform | name, domains, owner | restaurant, temporaryPassword |
| GET /admin/restaurants | platform | filter, cursor | list with paidUntil |
| PATCH /admin/restaurants/{id} | platform | domains, plan, status | restaurant |
| POST /admin/restaurants/{id}/payments | platform | amountPaise, utr, paidOn, periodEnd | payment, new paidUntil |

Phone numbers go in request bodies, never URLs.

**Stage 2:** `GET /t/{token}` (creates session, 302 to /menu), `POST /orders` (table session), `GET /orders/mine`, `POST /orders/{id}/cancel` (only New), `GET /orders?since=` (staff), `PATCH /orders/{id}` (accept, served, cancel, prepMinutes), `POST /tables` (owner). Accepted orders add items to the table's open bill. Marking that bill paid marks its orders Paid.

**Rate limits:** lookup 60 per 10 min per staff user; exports and resets 5 per hour; wrong redeem codes 5 per customer per 15 min; orders 5 per table session per 10 min; public menu 300 per min per IP. Do not rely on IP alone: diners may share one Wi-Fi address.

## 10. Performance (1 GB RAM Android)

| Target, p75 on throttled Slow 4G | Public, customer | Staff | Owner |
|---|---|---|---|
| JavaScript, compressed, first load | 170 KB | 200 KB | 250 KB |
| LCP | 2.5 s | 3 s | 3.5 s |
| INP | 200 ms | 200 ms | 300 ms |
| CLS | 0.1 | 0.1 | 0.1 |
| Requests, first load | 25 | 30 | 35 |

**Measured:** an almost empty app sends 133 KB (gzip). The public and customer budget is 170 KB (decision P5), so about 37 KB remains for our code.

| Page weight target, first load on a phone | Limit |
|---|---|
| Home | 600 KB, at most 25 requests |
| Menu | 500 KB before further scrolling |
| Display font | 30 KB |

- Server components by default; justify each client component.
- Public sections are server-rendered HTML and CSS. Use scroll-snap for rows. No video, animation library, scroll-jacking or per-frame layout reads in version 1.
- Set timeouts on database and Cloudinary calls; return `Retry-After` with 429.
- No client data or state libraries.
- Images have fixed dimensions, lazy load below the fold, about 80 KB (hero 120 KB). Use Cloudinary URLs, not the Next.js optimizer.
- Paginate long lists; group the billing menu by category and use `content-visibility`; debounce search 300 ms.
- Billing keeps an unsaved draft (item IDs, quantities, idempotency key) in localStorage and shows Saved / Not saved. Never show payment or redemption optimistically.
- Cache public menu and site data per restaurant by tag, cleared on owner edits. Private responses are `no-store`.
- Stage 2 polling: every 10 s with a `since` cursor, paused when hidden, backing off on errors.
- CI fails when a route exceeds its budget.

## 11. Infrastructure

| Free service | Limit | Effect |
|---|---|---|
| Render web | 512 MB, 0.1 CPU, sleeps after 15 min, ~1 min wake, 750 h per month | Demo only; not for production |
| Render free behaviour | May be suspended for unusually high outbound traffic; local files lost | Store no files; never load test it |
| Render Hobby workspace | 5 GB bandwidth, 2 custom domains then $0.25 each, 500 build minutes | Small charges as domains grow |
| Atlas Free | 0.5 GB, 100 ops/s, 500 connections, 10 GB in and out per 7 days | Throttles when exceeded |
| Cloudinary | 25 credits a month | Alert at 70% |
| Sentry Developer | 5,000 errors a month, 1 user | One login |

₹0 covers building and demos. Live billing needs the paid Render instance, a payment card and a domain (bought in the restaurant owner's account; code and hosting stay ours). Check each provider's commercial terms before launch. Render's free Postgres expires after 30 days and is not used.

**Environments:** local (Docker Compose with a MongoDB replica set), staging (Render free, own Atlas project), production. Separate secrets, databases and Cloudinary folders. No real customer data outside production.

**Container:** multi-stage Dockerfile, `output: "standalone"`, non-root user, `NODE_OPTIONS=--max-old-space-size=384`, `maxPoolSize: 10`, graceful shutdown.

**Variables:** `MONGODB_URI, AUTH_SECRET, PLATFORM_DOMAIN, CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET, SENTRY_DSN, LOG_LEVEL, APP_ENV`.

**First deploy:** Atlas project and least-privilege user → allow only Render outbound ranges → Render web service from Dockerfile (Singapore) → variables → health check `/api/health` → `sync-indexes` → create restaurant → domain and DNS → smoke test.

**CI/CD:** on pull request: typecheck, lint, unit and integration tests, audit, secret scan, build, bundle budget. On main: end-to-end tests, then deploy. Change the database in steps that work with old and new code. Roll back with Render's retained builds.

## 12. Operations

- JSON logs with requestId, restaurantId, route, status, duration; redact secrets and phones.
- `/api/health` checks the process; `/api/ready` checks the database.
- Alerts to two people: server errors, latency, restarts, lockout spikes, 70% of any limit. The uptime monitor's free terms must allow commercial use.
- Backups: Atlas daily snapshots if enabled (four kept), plus a weekly encrypted `mongodump` to an encrypted drive held by two members. Never in Git or CI artifacts.
- Recovery targets: lose at most 24 h with snapshots (7 days with export only); restore within 4 h. Test before launch and quarterly.
- Outage fallback: paper bill book, entered later.
- Incident: contain, rotate secrets, keep logs, tell affected owners, record the fix.
- Data deletion request: delete the profile and login, keep anonymous bill totals. Get legal advice (DPDP) before launch.

| Trigger | Action |
|---|---|
| First live restaurant | $7 instance |
| Memory often above 400 MB or OOM restarts | Check leaks and queries, then 2 GB ($25) |
| p95 above 800 ms for a week | Profile queries and indexes, then cache, then upsize |
| 350 MB stored, 70 ops/s sustained, or a day's loss unacceptable | Atlas Flex or dedicated |
| Bandwidth above 3.5 GB a month | Review images and caching |
| Second app instance | Revisit caches and the hash limit; add Redis only if measured |

Assumption: 100 bills a day at about 3 KB each is about 9 MB per restaurant a month. Three restaurants fill 0.5 GB in roughly 18 months, sooner with audit logs.

## 13. Testing

| Level | Covers | When |
|---|---|---|
| Unit | money, reward maths, deadlines, IST dates, CSV escaping | every PR |
| Integration | services, transactions, idempotency, indexes | every PR |
| Isolation and roles | every route as other tenant, each role, anonymous | every PR |
| Security | injection, mass assignment, Origin, lockout, uploads, headers, no secrets stored | every PR |
| Concurrency | 20 parallel pays or redemptions give one effect | every PR |
| End to end | menu, bill, pay, stamp, login, change PIN, redeem, void, export | before deploy |
| Device | 100 bills in a row on a real 1 GB phone, no reload or freeze | before launch |

### Load testing

A blocked request says nothing about application capacity.

1. **Capacity:** run the image locally with `--memory=512m --cpus=0.5` against a seeded database.
2. **Deployed:** optional, paid staging only, after reading Render's rules on load testing. Never Render free or production.

Workload (assumption): 3 restaurants, 30 menu reads and 2 bill writes per second, a login every 2 s. k6 constant arrival rate, 2 min warm-up, 10 min run, step up 25% until failure. Use many test accounts.

| Response | Recognised by | Counted as |
|---|---|---|
| Success | 2xx with `x-request-id` and expected body | capacity |
| App limit | 429 with our envelope | expected, reported separately |
| App failure | 5xx with `x-request-id` | failure |
| Platform block | 403, 429, 503 without `x-request-id`, or challenge page | excluded; run invalid above 0.5% |
| Network | timeout or reset | investigate |

Compare client counts with server logs. Record memory, CPU, database ops and event-loop delay. Pass: read p95 < 800 ms, pay p95 < 1.2 s, failures < 0.5%, no duplicates.

## 14. Sources
- https://render.com/docs/free and https://render.com/pricing
- https://www.mongodb.com/docs/atlas/reference/free-shared-limitations/
- https://better-auth.com/docs/plugins/username
- https://cloudinary.com/documentation/billing_and_plans
- https://sentry.io/pricing/

## 15. Suspension and domains

**Suspension.** The guard loads the restaurant status. When suspended, writes return `SUSPENDED` except login, logout, secret change and owner export requests. Resuming extends active cycle and unlocked reward deadlines by the suspended duration, once, in a transaction. The host resolver must return suspended restaurants (not treat them as unknown), and its 60 s cache means a change applies within a minute.

**Domains.** Admin adds the domain in Render, copies the shown DNS records to the owner's DNS, waits for verification and HTTPS, then saves it on the restaurant. No redeploy. Domains are unique, lowercase, without port; `www` is stored or redirected explicitly. A platform subdomain uses one wildcard domain. Render Hobby includes 2 custom domains, then $0.25 each per month (recheck). Record renewal dates.


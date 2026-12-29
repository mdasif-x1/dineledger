# Task plan

Do tasks in order. A task is done only when every box is ticked and the "Done means" rules in [AGENTS.md](AGENTS.md) are met.

Status on 27 December 2026. Ticked items passed in the build sandbox, not yet on real accounts or devices.

## T0 Proof tests
- [x] Better Auth: composite username, 6-digit secret, Argon2id, public endpoints disabled, database sessions
- [ ] Argon2 builds and runs in Docker with a 512 MB limit
- [x] First-load JavaScript against budget: **133 KB measured, within the revised 170 KB (P5)**
- [ ] A multi-document transaction works on Atlas Free (passed on a local replica set only)

## T1 Skeleton
- [x] Structure, lint boundaries, env validation, logger
- [ ] Docker image, Compose and CI workflow written but never run

## T2 Tenancy
- [x] Host resolver, tenant plugin, guard, error envelope, cross-tenant tests
- [ ] Route registry test; create-restaurant script; explicit `restaurantId` review of every repository

## T3 Accounts and security
- [x] Customer and staff login, lockout, IP limit, secret change, logout, session length, temporary secret expiry
- [x] Temporary secrets not stored in plain text; PIN reset service
- [ ] Staff unlock; owner reset route; audit entries (admin login is T3.5)
- [ ] HTTP-level tests of the auth routes; `Retry-After`; verify client IP header on Render

## T3.5 Platform admin
- [ ] Admin login with TOTP; create restaurant and owner; domains; record payment (unique UTR)
- [ ] Paid-until list, suspend and resume with deadline extension
- [ ] Rename restaurant status `disabled` to `suspended` in the existing code and keep suspended tenants resolvable
- [ ] Tests: non-admins and tenant hosts cannot reach admin routes

## T4 Menu and images
- [ ] Menu create, edit, archive, availability; signed uploads
- [ ] Wrong type, size or tenant is rejected
- [ ] Owner-managed categories with reorder; bulk paste with preview; two-tap price and availability

## T5 Public website (one section per step, DESIGN.md section 10)
- [ ] T5.1 Theme tokens, contrast check, header, footer
- [ ] T5.2 Menu page with chips, search, veg mark
- [ ] T5.3 Signature dishes hero and "Open now"
- [ ] T5.4 Category cards and featured dishes
- [ ] T5.5 Story, gallery, visit, review button; section on/off
- [ ] T5.6 Offers
- [ ] T5.7 Terms, privacy, SEO files, 404
- [ ] Budgets and Lighthouse pass; checked with missing photos, long names and reduced motion; asset rights recorded

## T6 Billing
- [ ] Open bills, pay, void, idempotency, draft and save status
- [ ] 20 parallel pays give one paid bill
- [ ] A three-item bill takes under 30 seconds on a phone

## T7 Loyalty
- [ ] Campaign settings and versions, cycles, stamp, reward, redeem code, void reversal, login creation
- [ ] Every rule in PRD 4.4 has a test
- [ ] 20 parallel redemptions give one discount

## T8 Dashboards
- [ ] Overview, sales, items, customers, inactive, rewards, activity log, CSV
- [ ] Totals match seeded data; staff cannot reach owner data

## T9 Release
- [ ] Choose product name, platform domain, uptime monitor
- [ ] Staging, backup and restore drill, alerts to two people, rollback rehearsed
- [ ] Local load test passes; 1 GB phone test passes
- [ ] Security headers verified; no personal data in logs
- [ ] Privacy notice and owner agreement checked and signed
- [ ] Production on the paid instance; owner and staff trained; paper fallback given

## T10 QR ordering (stage 2)
- [ ] Tables, sessions, orders, accept and reject, warnings, polling
- [ ] Tests: order from home, closed session, second phone, paid phone, two tables

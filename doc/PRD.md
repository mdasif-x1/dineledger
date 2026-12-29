# PRD: Restaurant SaaS

Version 2.0 · 27 December 2026 · Product name: not yet chosen

Related: [TRD.md](TRD.md) (how), [DESIGN.md](DESIGN.md) (look and feel), [TASKS.md](TASKS.md) (order), [AGENTS.md](AGENTS.md) (agent rules).

## 1. Goal

One multi-tenant product that gives small-town Indian restaurants a website, item-wise billing, spend-based loyalty and, later, optional QR ordering. It must help bring customers back without changing how the restaurant serves them.

Assumption to test in the pilot: owners cannot easily tell who returns, and have no simple way to reward them.

## 2. Users

| Role | Does | Cannot |
|---|---|---|
| Customer | Views own rewards and history; orders by QR (stage 2) | See anyone else's data |
| Staff | Bills, marks paid, stamps, redeems, handles orders | See customer list, revenue, exports or audit log; void paid bills; reset PINs |
| Owner | Everything for their own restaurant | See other restaurants |
| Platform admin (our team) | Creates restaurants, domains and first owner accounts | Edit a restaurant's bills |

## 3. Stages

| Stage | Scope |
|---|---|
| 1 | Public website, menu, billing, loyalty, owner and staff screens, basic reports, CSV export, Google review button |
| 2 | QR ordering |
| 3 | Fuller reports, Google Sheets sync, kitchen screen, only if a restaurant asks |

## 4. Stage 1 requirements

### 4.1 Public website
- Pages: home, menu, gallery, about, visit (address, map link, hours, call, WhatsApp), rewards login, privacy policy, terms (including loyalty rules).
- Each optional home section (kitchen story, gallery, featured dishes, categories) shows only when it has content and can be switched off.
- Only real content: no invented ratings, review counts, savings or urgency. Photos must be owned or licensed by the restaurant.
- The public menu is view only.
- Owner can change name, colour, logo, photos, text, hours and contacts.
- **Google review:** a button shown to everyone, opening the restaurant's review link. Never tied to a reward, and no filtering of unhappy customers.

### 4.2 Menu
- The owner creates, renames, reorders and removes their own categories. The app has no fixed menu.
- Bulk entry: paste lines of `category, item, price`, check the preview, then save.
- Price and availability can be changed in two taps.
- Items have category, name, price, veg / non-veg / egg mark, optional description and photo, an available switch and a "featured" switch.
- Sizes such as half and full are separate items.
- Removing an item archives it, so old bills stay correct.

### 4.3 Billing
- Staff add items to a bill, optionally with a table label, and mark it paid.
- Payment happens at the desk. The app records no payment method and processes no money.
- Phone and name are optional. Guest bills count in sales, not in customer profiles.
- Only the owner can void a paid bill, with a reason.
- No GST, service charge or printed invoice. This is not a tax invoice system.

### 4.4 Loyalty
- A paid bill with a phone number, at or above the minimum bill, adds one stamp and the amount actually paid.
- A customer earns at most one stamp every 3 hours.
- A cycle starts at the first stamp and keeps the rules in force at that moment.
- A cycle that misses its deadline expires.
- When visits are complete, a reward unlocks: spend × rate, rounded down to a whole rupee, raised to the floor if set, limited to the cap.
- A reward is single use, has no cash value and reduces a later bill.
- Redeeming needs the 6-character code on the customer's rewards page. The code changes after use.
- After a cycle completes, the next eligible bill starts a new one, even if the reward is unused. A redemption bill therefore counts as the first visit, at the amount actually paid.

| Owner setting | Default | Allowed |
|---|---|---|
| Visits required | 6 | 2 to 30 |
| Cycle length | 60 days | 1 to 365 |
| Reward rate | 6% | 0 to 20% |
| Cap | ₹300 | 0 or more |
| Floor | off | 0 to cap |
| Reward validity | 30 days | 1 to 365 |
| Minimum bill for a stamp | ₹0 | 0 or more |
| Minimum redemption bill | 2 × reward | 1 × or more |

- The terms page states the current reward rules, expiry and that rewards have no cash value.
- Staff tell the customer why the phone number is taken. It is not used for marketing without separate consent.

### 4.5 Customer login
- Phone and a random 6-digit temporary PIN, sent by staff through a `wa.me` link. No OTP.
- PIN must be changed at first login. Temporary PINs expire in 72 hours.
- Only the owner can reset a PIN. A reset gives a new random PIN.

### 4.6 Owner dashboard
- Sales today, week and month; bill count; average bill; change from last month; busiest hours.
- Best and worst selling items.
- Customers: search, visits, total spend, last visit, progress, top 3 items by quantity (ties go to the most recent).
- Inactive customers (not seen for a chosen number of days).
- Rewards unlocked, redeemed, expired and discount given.
- Settings, staff accounts, activity log, CSV exports.
- Figures are **sales, not profit**.

### 4.7 Staff screens
- Billing, open bills, stamp and redeem, customer lookup by full phone number (name, progress and usable rewards only), today's bill count and total.

## 5. Stage 2: QR ordering
- Each table has a QR. Scanning starts a 2-hour table session and shows the menu.
- Every order waits for staff to accept. Staff also enter verbal orders.
- All sessions for a table close when its bill is paid.
- No ordering from history, and no table code.
- Staff see warnings for: new table, second phone, phone that already paid.
- Customer can cancel only while the order is New.
- Statuses: New, Accepted, Served, Paid, Cancelled.
- Staff can set a preparation time that the customer sees. A waiter visits only for changes or unavailable items.

These checks reduce fake orders. They cannot prove a person is at the table; staff acceptance is the final control.

## 6. Acceptance criteria

| Who | Criterion |
|---|---|
| Staff | A three-item bill is created, paid and stamped in under 30 seconds |
| Staff | A reward can be applied once, only with the customer's code |
| Customer | Sees visits, days left and reward after PIN login |
| Customer | Browses menu and contact details without login |
| Owner | Rule changes affect new cycles only |
| Owner | Dashboard totals match the bills |
| Everyone | Works on a 1 GB RAM Android phone (targets in TRD section 10) |

## 7. Pilot

90 days, one restaurant. Record: share of paid bills with a phone number, members returning within 30 days, rewards redeemed, discount given, staff time per bill, and whether the owner will pay.

A comparison group is needed before claiming the programme caused extra visits.

## 8. Out of scope for version 1
Online payment, OTP, tax invoices, inventory, delivery, referrals, birthday offers, AI offers, automated WhatsApp messages.

## 9. Decisions applied in version 2.0

| # | Decision |
|---|---|
| P1 | Veg / non-veg / egg mark and structured opening hours: in |
| P2 | Owner-managed offer banners, with no billing effect: in |
| P3 | Events cards: later |
| P4 | Table reservations: not in version 1; Call and WhatsApp |
| P5 | Public and customer JavaScript budget: 170 KB |

## 10. Main risks

| Risk | Mitigation | Blocks launch |
|---|---|---|
| One restaurant sees another's data | Scoped queries, guard, plugin, tests | Yes |
| Staff stamp or redeem for themselves | Redeem code, 3-hour rule, audit log | Audit and code, yes |
| Site too slow on 1 GB phones | Budgets, real-device test | Yes |
| Free tier limits or sleep | Paid instance before live billing | Yes |
| Backup cannot be restored | Restore drill | Yes |
| Owners do not adopt | Pilot with one restaurant first | No |

## 11. Platform admin and subscriptions (version 1)

- Our team creates each restaurant and its first owner from a private admin page on the platform domain. Public self-registration comes later.
- Payments are taken by UPI outside the app. We confirm the money in the bank, then record amount, date and UTR. A screenshot is never proof.
- Each restaurant has a plan and a paid-until date. The admin sees who expires soon.
- After expiry there are 7 days of grace with a warning to the owner. Then we suspend: no new bills or changes; the owner can still sign in and export data; customers can still view rewards. Reward and cycle deadlines are extended by the suspended days.
- Suspension is a manual action by the admin, never automatic.

## 12. Domains

- Each restaurant uses its own domain, bought in the owner's account, pointing to our one app.
- Optional: a subdomain of our platform domain for restaurants without one yet.
- Print table QR codes only after the address is final. If it changes, the old address must redirect.

## 13. Later
Public sign-up form with UTR entry and a pending queue, automated payments, automated domain setup.


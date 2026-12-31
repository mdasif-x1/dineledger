# UI Migration Inventory & Checklist (`docs/ui-migration.md`)

> Design source of truth: Main public website (`SiteHeaderNav`, `HeroRotatingTable`, `MenuBrowser`, `visit/page.tsx`) + `docs/design-system.md`.
> Palette: Deep Nawabi umber-crimson (`#3F1414` / `#4A1815` / `#240B0B`), Antique Gold (`#FBBF24`), Warm Ivory (`#FAF6EF`), Crisp White (`#FFFFFF`), Distinct Status (`#15803D` success, `#B45309` warning, `#DC2626` error).
> Fonts: `Cormorant Garamond` (headings) + `Plus Jakarta Sans` (body/tables/forms).

## 1. Utility & Legal Pages
- [x] `/privacy` (`src/app/(site)/privacy/page.tsx`) — Restyled with `#FAF6EF` backdrop + white Nawabi card
- [x] `/terms` (`src/app/(site)/terms/page.tsx`) — Restyled with `#FAF6EF` backdrop + white Nawabi card
- [x] `404` (`src/app/not-found.tsx`) — Restyled with `#4A1815 → #240B0B` Nawabi card + `#FBBF24` gold CTA

## 2. Auth Pages (Owner, Staff, Platform Admin)
- [x] `/owner/login` (`StaffAuthForms.tsx`) — Restyled with `#3F1414 → #1A0707` backdrop, crimson card header, `#4A1815` pill button
- [x] `/owner/change-password` (`StaffAuthForms.tsx`) — Restyled with matching Nawabi card & inputs
- [x] `/staff/login` (`StaffAuthForms.tsx`) — Restyled with matching Nawabi card & inputs
- [x] `/staff/change-password` (`StaffAuthForms.tsx`) — Restyled with matching Nawabi card & inputs
- [x] `/admin/login` (`AdminAuthForm.tsx`) — Restyled with matching Nawabi card & TOTP input

## 3. Owner Workspace (`/owner/*`)
- [x] Owner Shell (`UtilityShell.tsx` + `.portal-shell`) — Deep Nawabi sidebar rail (`#3F1414 → #240B0B`), Mehrab emblem, `#FBBF24` active pill, `#FAF6EF` work canvas
- [x] `/owner` (`page.tsx`) — Nawabi KPI cards & crimson/ivory typography
- [x] `/owner/menu` (`OwnerMenuClient.tsx`) — Inherits `.portal-shell` table, input, and heading tokens
- [x] `/owner/tables` (`OwnerTablesClient.tsx`) — Inherits `.portal-shell` table, input, and heading tokens
- [x] `/owner/customers` & `/owner/customers/[id]` — Inherits `.portal-shell` table, input, and heading tokens
- [x] `/owner/bills` (`OwnerBillsClient.tsx`) — Inherits `.portal-shell` table, input, and heading tokens
- [x] `/owner/staff` (`OwnerStaffClient.tsx`) — Inherits `.portal-shell` table, input, and heading tokens
- [x] `/owner/site` (`OwnerSiteClient.tsx`) — Inherits `.portal-shell` table, input, and heading tokens
- [x] `/owner/exports` (`page.tsx`) — Restyled export cards with `#4A1815` Download CSV pills
- [x] `/owner/audit` (`OwnerAuditClient.tsx`) — Inherits `.portal-shell` table, input, and heading tokens

## 4. Staff Counter Workspace (`/staff/*`)
- [x] Staff Shell (`UtilityShell.tsx` + `.portal-shell`) — Deep Nawabi sidebar rail + mobile nav
- [x] `/staff`, `/staff/orders`, `/staff/bills`, `/staff/lookup` — Inherits `.portal-shell` tokens & distinct semantic status colors
- [x] `/staff/today` (`page.tsx`) — Restyled counter summary cards

## 5. Platform Admin (`/admin`)
- [x] `/admin` (`AdminConsoleClient.tsx`) — Inherits `UtilityShell` + `.portal-shell` tokens

# Design System — Reference Screenshots (`restaurant-premium-main`)

> Source of truth: 9 reference screenshots (`01-hero-rotating-table.png` through `09-every-night-has-a-mood.png`).
> Values marked *(estimated)* are visually sampled from the screenshots.

## 1. Color Tokens
- **Crimson / Burgundy Primary:** `#7F1D1D` *(estimated)*, `#881337` *(estimated)*, `#6B141A` *(estimated)*
- **Hero Warm Umber / Deep Band:** `#5C2415` *(estimated)* to `#3F1414` *(estimated)*
- **Marquee / Accent Red:** `#B91C1C` *(estimated)*, `#991B1B` *(estimated)*
- **Gold Accent:** `#FBBF24` *(estimated)*, `#EAB308` *(estimated)*
- **Linen / Cream Surface:** `#FAF6EF` *(estimated)*, `#EFE5D5` *(estimated)*, `#F5EFE6` *(estimated)*
- **Pure White Card Surface:** `#FFFFFF`
- **Ink / Text:** `#0F172A` *(estimated)* on light, `#FFFFFF` & `#CBD5E1` *(estimated)* on dark
- **Borders:** `#E2E8F0` *(estimated)* on light, `rgba(251, 191, 36, 0.35)` *(estimated)* on dark pills

## 2. Typography
- **Display / Condensed Headings:** Bold uppercase condensed sans-serif (e.g. `Bebas Neue` / `Oswald` / `Anton` *(estimated)*), tight tracking (`-0.02em` *(estimated)*), line-height `0.95–1.05` *(estimated)*.
  - Hero Dish Title: `clamp(42px, 6vw, 72px)` *(estimated)*, weight `800`, 2-line split (`WHITE` + `GOLD`).
  - Section Heading: `clamp(28px, 4vw, 48px)` *(estimated)*, weight `800`, uppercase.
- **Body / UI:** Clean geometric sans-serif (`Inter` / `Plus Jakarta Sans` *(estimated)*), `14px–16px`, weight `400–600`, line-height `1.5–1.6`.

## 3. Spacing, Grid & Radii
- **Max Container Width:** `1152px` (`max-w-6xl`) *(estimated)*
- **Section Vertical Padding:** `48px–80px` *(estimated)*
- **Border Radius:**
  - Floating Navbar Pill & CTA Buttons: `9999px` (`rounded-full`)
  - Feature Cards & Book Spread: `16px–24px` (`rounded-2xl` / `rounded-3xl`) *(estimated)*
  - Circular Dish Thumbnails & Hero Table: `9999px`
- **Shadows:** `0 12px 32px rgba(15, 23, 42, 0.12)` *(estimated)* on elevated white cards.

## 4. Core Components
- **Floating Pill Navbar:** Sticky top, centered `max-w-6xl` rounded-full `#6B141A` bar with gold hairline border, brand mark left, uppercase nav links center (`HOME`, `MENU`, `GALLERY`, `VISIT`), gold CTA pill right.
- **Crimson Marquee Ticker:** Full-bleed `#B91C1C` strip, `11px` bold uppercase white text separated by `✦` / `♦`.
- **Signature Combo / Dish Cards (`03-kitchen.png`):** White card, top-left yellow pill badge (`CHEF'S PICK`, `SIGNATURE`), bottom-left category pill, bottom-right rating pill, bold uppercase title, subtitle, strikethrough + bold price, green `Save` pill.
- **Interactive Menu Builder (`02-set-your-own-table.png`):** Left circular table, center category pills + dish rows with circular thumbnails & `+` buttons, right "YOUR TABLE" ticket.
- **Menu Book (`07-menu-book.png`):** Cream 2-page spread with chapter index left, dotted dish-price rows right, bottom chapter chips.

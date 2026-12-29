# Design rules

Version 2.0 · 27 December 2026. Items marked **(P#)** refer to decisions in PRD section 9. Performance budgets (TRD section 10) override any visual idea.

## 1. Direction
Warm editorial restaurant design: strong food photography, confident type, deep colour, restrained motion. Each restaurant keeps its own identity.

The Wok screenshots and notes are **inspiration only**. Never copy its name, logo, text, photos, video, Chinese characters or layout pixel for pixel. No source code was provided.

## 2. What we take from the reference

| Reference section | Decision | Our version | Why |
|---|---|---|---|
| Rotating table hero | Adapt | **Signature dishes** hero: one large dish photo, name, price, veg mark, a CSS scroll-snap row of up to 6 dishes | Same focus without drag code or 8 large cut-outs |
| Set your own table | Stage 2 | The visual idea (photo rows, +, live ticket) becomes the **QR ordering cart** | Public menu is view only |
| Kitchen video and combos | Adapt | **Our kitchen**: one photo, short story, featured items | Video is too heavy for the target phones |
| Expanding photo strips | Adapt | **Categories**: photo cards in a scroll-snap row; tap opens that menu category | No hover dependency, no scroll script |
| Cocktail reel, pinned | Reject pinning | **Popular dishes**: native horizontal scroll | Never hijack vertical scroll |
| Offer slider | Adapt | **Offers** card(s), manual swipe, no autoplay | Useful to owners |
| Menu book, 3D flips | Reject flips | **Menu** as a readable page: category chips, photo, dotted leaders, veg mark | Keep the look of a printed menu, stay readable |
| Fire & Steam wipe | Reject | Gallery | Two videos for decoration |
| Night cards, auto marquee | Defer (later) | Events cards, later | Not every restaurant has events |
| Booking card | Not in scope | Call and WhatsApp buttons | No reservation workflow exists |
| Scrolling ticker, jelly ribbon, typing headline, particles | Reject | none | Constant repainting, covers content |

### Problems visible in the reference that we must not repeat
- The fixed header and bottom ticker cover headings and controls.
- Cards cover the large "DELICIOUS" headline.
- Some dishes show another dish's photo (spring rolls, har gow).
- Faded text over video is unreadable.
- "24/7 home delivery" sits beside "open until 23:30".
- Ratings, review counts and struck-through prices have no visible source.

## 3. Theme

Each restaurant picks a preset and may change the two brand colours.

| Token | Default "Editorial" preset |
|---|---|
| Primary | `#8E1230` (burgundy) |
| Accent | `#F2B705` (gold): fills with dark text, or text on dark only |
| Background / surface | `#FBF6EE` (cream) / `#FFFFFF` |
| Text / muted | `#1C1917` / `#57534E` |
| Success / warning / danger | `#15803D` / `#B45309` / `#B91C1C` |
| Spacing | 4, 8, 12, 16, 24, 32, 48, 64 |
| Radius | controls pill or 8 px, cards 16 px |
| Body | 16 px minimum, line height 1.5 |
| Headings | `clamp(28px, 8vw, 72px)` |

- Saving a theme checks 4.5:1 contrast for text pairs.
- Public site: one subsetted, self-hosted display font (WOFF2, at most 30 KB, `font-display: swap`) plus the system font for body and prices. Staff and owner screens: system font only.
- Admin screens stay calm and neutral; the editorial style is for the public and customer pages.

## 4. Motion

| Allowed | Not allowed |
|---|---|
| CSS transform and opacity, 150 to 250 ms | Scroll-jacking or pinned sections |
| One-time fade-up on reveal (CSS or a tiny IntersectionObserver) | Measuring layout every frame |
| Press feedback on buttons and cards | Autoplay carousels, marquees, canvas effects |
| 150 ms page fade | Animation libraries, parallax, 3D |

Everything is off under `prefers-reduced-motion`. No action or information depends on hover. Content is visible if JavaScript fails.

## 5. Images
- Owner uploads only photos they have the right to use, and confirms this at upload.
- Each dish shows its own photo, or a neat text-only card. Never a substitute photo.
- Fixed aspect ratios (dish 1:1, hero 4:5 on phones and 16:9 wide, category 3:4).
- `srcset` at 320, 640, 960; lazy load below the fold; only the hero is preloaded.
- AVIF or WebP through Cloudinary automatic format. Alt text is the dish or scene name.
- No video in version 1.

## 6. Home page order (phone first)
1. Header: logo, Menu, Call. Not taller than 56 px.
2. Signature dishes hero, with "Open now · until …" from real hours.
3. Offers, if any.
4. Category cards.
5. Popular or featured dishes.
6. Our kitchen / story.
7. Gallery preview.
8. Visit: address, hours, map link, Call, WhatsApp, Google review.

A section with no content is not rendered. Owner can switch optional sections off. Laptop uses its own two-column layouts, not stretched phone cards. At most one fixed bar, never covering content.

## 7. Other screens

| Screen | Content |
|---|---|
| Menu | Sticky category chips; photo, name, short text, veg mark, price; search over names |
| Customer login, change PIN | One column, large fields, plain help text |
| Rewards | Visit progress, days left, locked amount, unlocked reward with minimum bill, expiry, code |
| Staff billing | Category tabs, item tiles, bill bottom sheet, visible total, Mark paid |
| After pay | Stamp progress; new login shown once with "Send on WhatsApp" |
| Lookup, open bills | As in PRD 4.7 |
| Orders (stage 2) | Large table number, warnings in text and icon |
| Owner | Overview, menu, customers, rewards, settings, activity, exports; simple CSS bars |

## 8. States and accessibility
Every data view has loading (same-size skeleton), empty (one next action), error (retry and request ID) and success. Touch targets at least 48 px. Semantic HTML, visible focus, labelled fields, keyboard use, meaning never by colour alone. Target WCAG 2.2 AA. Money and loyalty actions show success only after the server confirms.

## 9. Honest content
No invented ratings, reviews, counts, savings, scarcity or countdowns. A struck-through price appears only if it was the real selling price. An offer banner is text only: billing applies no discount from it, so staff and terms must match what it says.

## 10. How each section is built
1. Build one section.
2. Screenshot at 360×800, 390×844 and 1600×900.
3. Compare with this file; fix.
4. Check touch, keyboard, reduced motion, empty content, long names and missing photos.
5. Measure bytes and JavaScript.
6. Get approval, then start the next section.

## 11. Menu management and platform admin

| Screen | Content |
|---|---|
| Menu manager | Categories with reorder buttons; items with price edit and availability switch in two taps; add item; photo optional |
| Bulk entry | Paste box, preview table with errors per line, Save all |
| Admin: restaurants | Name, domain, plan, paid-until, status; "expiring soon" first |
| Admin: new restaurant | Name, domain, owner phone; temporary password shown once |
| Admin: payment | Amount, date, UTR, new paid-until |

Admin and manager screens are plain and dense: no editorial styling.


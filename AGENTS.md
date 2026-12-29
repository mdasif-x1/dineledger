# AGENTS.md

Read these project docs first before changing code:
- `doc/AGENTS.md` (strict coding agent rules)
- `doc/PRD.md` (product rules, v2.0)
- `doc/TRD.md` (technical architecture, security, API, budgets)
- `doc/DESIGN.md` (visual system, motion, accessibility, screenshot gate)
- `doc/TASKS.md` (ordered task plan T0 → T10)
- `doc/DECISIONS.md` (locked decisions resolving spec conflicts for this fresh build)

Key reminders:
- Work one task from `doc/TASKS.md` at a time. Before coding, list files to change and how to test.
- Public/customer first-load JS budget: 170 KB gzip (measure after every phase).
- TypeScript strict, no `any`, no `@ts-ignore`, explicit `restaurantId` in every repo query.
- Money is integer paise; dates go through `src/lib/time.ts` (`Asia/Kolkata`).
- Never commit `.env*`, real customer data, secrets, or third-party upstream skill clones.

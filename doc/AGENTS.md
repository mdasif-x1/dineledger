# AGENTS.md: rules for the coding agent

## Read first
`doc/PRD.md`, `doc/TRD.md`, `doc/DESIGN.md`, `doc/TASKS.md`. Product rules come from the PRD, technical rules from the TRD. If they conflict or something is missing, stop and ask.

## How to work
1. Do one task from `TASKS.md` at a time. Do not start the next without approval.
2. Before coding, list the files you will change and how you will test.
3. Do not add features, change product rules or "improve" the workflow.
4. Ask before adding a dependency, changing the data model or API, or weakening any control. For a dependency give: purpose, alternative, size, maintenance status.
5. Check the documentation for the pinned version instead of relying on memory.
6. Finish with: what changed, commands run, real results, anything not done.

## Working from design references
- Reference screenshots and notes show quality and behaviour. Never copy another business's name, text, photos, video or branding.
- Build one section at a time and follow DESIGN.md section 10. Show screenshots before moving on.
- Never add invented content (ratings, offers, reviews) even as placeholder text in production builds. Label sample data clearly.
- Follow the decisions in PRD section 9. Anything marked "later" or "not in version 1" is out of scope.

## Code rules
- TypeScript strict. No `any`, no `@ts-ignore`, no disabled lint rules without a stated reason.
- Respect module boundaries. Only `repo.ts` touches models.
- Every route uses the guard and has isolation and role tests.
- Every tenant query includes `restaurantId`, taken from the server context and written explicitly in the repository. Do not rely on the Mongoose plugin.
- Never trust client prices, totals, roles or IDs of restaurants.
- Money is integer paise. Dates go through `lib/time`.
- Money and loyalty changes use one transaction and an idempotency key.
- No external calls inside a transaction.
- Server Components by default. Stay within bundle budgets.
- Comment why, not what.

## Never
- Never log or store PINs, passwords, temporary secrets or cookies in plain text.
- Never put secrets in code, tests or Git. Keep `.env.example` without real values.
- Never use real customer data outside production.
- Never delete or skip a failing test to pass CI.
- Never run load tests against free hosting or production.
- Never run destructive database commands without explicit approval.

## Commands
Create these in T1 and keep them accurate: `npm run dev`, `typecheck`, `lint`, `test`, `test:int`, `test:e2e`, `build`, `budget`.

## Done means
Typecheck, lint, tests and build pass; new behaviour has tests; loading, empty and error states exist; works at 360 px width and with reduced motion; assets have recorded rights; docs updated if behaviour or setup changed.

# AGENTS.md — Entry point for AI coding agents

You are working on the **Smart Roster Management System** (DataStraw internship assignment) for Nidhi Mahadik.
This file tells you where to start and what not to break. The detailed rules are in `RULES.md` and `docs/`.

## Read in this order

1. `RULES.md` — working rules and the definition of done (section 13).
2. `docs/DOMAIN_RULES.md` — scheduling semantics. **This file wins** on any scheduling question.
3. `docs/PRD.md` — scope, priorities, traceability IDs, time-cut order.
4. `docs/TASKS.md` — the build order. Work task by task; find the first unchecked task in the current phase.
5. `docs/ARCHITECTURE.md` — stack, folder rules, data model, API contract, env vars, CI.
6. `docs/SEED_DATA_SPEC.md` and `docs/ASSUMPTIONS.md` — the data you seed and the decided assumptions.
7. `docs/DESIGN.md`, `docs/TEST_PLAN.md`, `docs/SECURITY.md` when the task touches UI, tests or security.

## What to build now

Follow `docs/TASKS.md`. Phases 0–5 are done (documents, tooling, schema and seed, pure domain engine, services and API tests, design system, app shell, all configuration screens). Start at **TASK-060** in Phase 6.
The target is a deployed, working app before the expected submission deadline on **Fri 18 Dec 2026 morning** (owner deadline recorded in `docs/ASSUMPTIONS.md` A-13). If time slips, apply the cut order in `PRD.md` section 5 and say what was cut.

## Non-negotiables (the usual agent mistakes)

- Scheduling logic lives only in `src/domain` and is pure: no Prisma, no React, no Node I/O, no clock, no randomness. Use the public functions in `ARCHITECTURE.md` section 5.
- Never hardcode business values: no brand/employee/process names, no weekday rules ("Sunday off"), no dates, no staffing numbers in logic. All come from the database or settings.
- One validator decides conflicts. Do not write a second conflict check in a service, route or component.
- Never bypass `DOMAIN_RULES.md` rules: locked leave/comp-off/unavailability days are never changed by the generator or manual edits; the publish gate counts non-rollup errors only; working rollup conflicts are never counted.
- Use the exact API contract in `ARCHITECTURE.md` section 7 (paths, status codes, error shape, `expectedRevision`, no-store).
- The demo has no login. Never add auth screens or admin secrets. Never put `DEMO_RESET_TOKEN` in client code. The reset is an operator script only.
- Do not use `new Date()` in domain code; dates are `YYYY-MM-DD` strings with `YYYY-MM` months.
- Do not `migrate reset` or `db push` outside the guarded test database. Use `prisma migrate deploy`.
- Tests come with code. Test titles start with their `TC-xx` ID from `TEST_PLAN.md`. Do not skip tests or weaken assertions.
- Do not add dependencies without a reason and the owner's approval (`RULES.md` section 12).
- If you change behaviour, API, schema, seed or UI, update the owner doc in the same commit.

## Commands (expected; confirm in package.json after scaffolding)

```bash
npm ci                 # install from lockfile
npm run dev            # local dev server
npm run lint           # ESLint, including layer import rules
npm run typecheck      # tsc --noEmit
npm run test:unit      # Vitest, domain tests (no DB)
npm run test:integration  # Vitest against TEST_DATABASE_URL (must end in _test)
npm run test:e2e       # Playwright
npm run build          # production build
npm run db:migrate     # prisma migrate deploy
npm run db:seed        # load SEED_DATASET
npm run demo:reset     # operator reset via token (not exposed in UI)
```

## When you are unsure

- A question about scheduling → answer from `DOMAIN_RULES.md`. If the file truly does not cover it, stop and ask the owner with 2–3 options and a recommendation. Do not invent a rule in code.
- A question about scope → answer from `PRD.md`. If it is not there, it is out of scope.
- A contradiction between documents → the owner file wins (`RULES.md` section 2); fix the other doc in the same commit.

## Reporting back

At the end of a work block, say briefly: what you changed, which checks you ran and what they showed, what you could not check, and the next unchecked task. Never claim a UI works if you did not view it.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

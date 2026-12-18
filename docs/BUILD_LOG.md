# BUILD_LOG.md — Work log

> A short record of each work block: what changed, what was checked, and what is next.
> The work order lives in `docs/TASKS.md`. This file does not define rules.
> New entries go at the top, newest first.

---

## 2026-12-18 — Pre-Phase 4 docs sync and repository gap fixes

**Done**
- Updated owner docs to match the current code and state: `AGENTS.md`, `RULES.md`, `README.md`, `docs/TASKS.md`, `docs/SEED_DATA_SPEC.md`, `docs/DOMAIN_RULES.md`, `docs/ARCHITECTURE.md`, `docs/TEST_PLAN.md`, `docs/SECURITY.md`.
- README: corrected the clone directory, the seed script description (it replaces all tables in one transaction), the live URL, and added the build log to the document list.
- Seed spec: fixed the process-type count to 4 and noted that the DRAFT/revision-1 roster row is created by the Phase 4 service.
- Domain rules: added `NON_OPERATING` to the shortfall cause list, matched the `SHIFT_WEEKLY_OFF` ranking to the code, and noted that `MANUAL_ESCALATION` has no delta.
- Architecture: documented the implemented schema (TEXT ids and ISO dates, JSON stored as text, timestamps `TIMESTAMP(3)`, mirror columns, `calendar_profile_day.id`, constraint counts) and the repository transaction helpers.
- Code fixes: removed the audit update/delete functions so the repository is append-only; added `src/repositories/calendarProfileRepository.ts`; added `src/repositories/transaction.ts` with `withTransaction` and `withAdvisoryLock`.

**Checks**
- `npm run lint`, `npm run typecheck`, `npm run test:unit` (14 files, 63 tests), `npm run test:integration` (1 file, 2 tests), `npm run format:check` and `npm run build` passed after all edits.

**Not done / not checked**
- Phase 4 is not started. The production Neon database is still not migrated.

**Next unchecked task:** TASK-040 — API conventions.

## 2026-12-18 — Phase 2 gap fixes and Phase 3 domain engine

**Done**
- Phase 2 fixes: rewrote `seed/seed-dataset.ts` to the full 34-employee, 15-brand, 30-process dataset; added `prisma/seed.ts`; added migration `20261218090000_phase2_constraints` with foreign keys, CHECK constraints and indexes; added `TC-31` dataset and baseline checks.
- Seed spec fix: UrbanNest uses `Sundays and holidays off` (matching its closed-Sunday policy) and Aarav Sharma is flexible with preferred Sunday plus backup cover. This removes fixed-off gaps from the December 2026 baseline. Updated `docs/SEED_DATA_SPEC.md`.
- Phase 3: added pure `src/domain` modules for types, dates, canonical ordering/ids, message catalogue, requirements, day status, coverage, HC-05, validator, suggestions, impact analysis and generator. Added unit tests titled TC-04…TC-44, TC-16…TC-43 and TC-31.
- Performance: validator now precomputes assignments/covers; generator uses a fast backup-candidate check. Seed FULL generate runs in about 3.5 s in the unit test.

**Checks**
- `npm run typecheck` passed.
- `npm run test:unit` passed: 14 files, 63 tests.
- `npm run test:integration` passed: 1 file, 2 tests.
- Seed December 2026 FULL baseline: 1054 entries, 5 ERRORs, 12 INFO, 0 cross-brand gaps, warnings within the limit.

**Database verification (guarded test database `app_test`)**
- Applied all 4 migrations to `app_test` with guard checks. The first run exposed missing primary keys in the init migration and a missing `id` column on `calendar_profile_day`; added both to the Phase 2 constraints migration and re-applied cleanly.
- Fixed the seed runner order (pods before employees, then pod lead updates) and raised the interactive transaction timeout to 60 s for the remote test database.
- Ran `prisma/seed.ts` on `app_test`: succeeded. Row counts matched the dataset for all 14 seeded tables; the database has 20 primary keys, 18 foreign keys and 21 CHECK constraints. A foreign key violation was rejected with code 23503 and a CHECK violation with code 23514.
- `TC-31` unit test passed.

**Not done / not checked**
- The migration and seed were applied only to the guarded `app_test` database, not to the production Neon database.
- TC-44 revert-on-published and no-write preview behaviour are service/API tests; Phase 3 covers the pure impact portion only.

**Next unchecked task:** TASK-040 — API conventions.

## 2026-12-17 — TASK-016 preview deploy and Neon database wiring

**Done**
- Wired Neon Postgres through `neon.ts` (project `young-hat-87970862`, org `org-shy-king-49977177`). Committed and pushed `@neon/config`, `@neon/env`, `.gitignore` and `neon.ts` as `56cc577`.
- Created a separate Neon branch `preview` from `production`, with no expiration. Preview and production use different connection strings.
- Created the Vercel project `rosterly-68sk` for `NIdhihihi/Rosterly` (`rosterly-68sk.vercel.app` production, `rosterly-68sk-preview.vercel.app` preview alias).
- Set Vercel Preview env vars (`APP_ENV=preview`, `NEXT_PUBLIC_APP_URL=https://rosterly-68sk-preview.vercel.app`, preview `DATABASE_URL` and `DIRECT_DATABASE_URL`, `LOG_LEVEL=info`, `SEED_DATASET=seed-dataset`, `DEMO_RESET_ENABLED=false`) and Production env vars (`APP_ENV=production`, production Neon branch URLs, matching settings, no reset token).
- Deployed the skeleton: production URL `https://rosterly-68sk.vercel.app`, preview URL `https://rosterly-68sk-preview.vercel.app`. Disabled Vercel Authentication on the project so preview URLs are public per ADR-016 (public previews, fictional seed data only).

**Checks**
- Local `npm run build` passed with Neon `.env.local`.
- Vercel production and preview builds passed (Next.js 16.5.2).
- `GET https://rosterly-68sk.vercel.app/api/health` returned 200 `{"status":"ok","components":{"database":"ok"}}`.
- `GET https://rosterly-68sk-preview.vercel.app/api/health` returned 200 `{"status":"ok","components":{"database":"ok"}}`; `/api/health/live` returned 200 `{"status":"ok"}`. Both have `Cache-Control: no-store` and `x-request-id`.
- First Vercel deployment is assigned to Production by Vercel; the preview deployment was then built from the same commit with Preview env vars.

**Not done / not checked**
- Database tables and migrations start at TASK-020; only the health check runs now.
- GitHub-push auto-deploy did not trigger during setup; deployments were published with the Vercel CLI. Check the Vercel GitHub integration at TASK-080 before relying on push previews.
- No nonce middleware yet for CSP; production and preview CSP still uses `'unsafe-inline'`.
- A Vercel project named `rosterly` also exists and was not used.

**Next unchecked task:** TASK-020 — Prisma schema and first migration. Start Phase 2 in a new session.

## 2026-12-17 — Audit risk accepted, CI audit made advisory

**Done**
- Pushed Phase 1 to `main` as `c16e7bc` after formatting `tsconfig.json` (the pre-commit hook had blocked the earlier commit). Owner added branch protection on `main` (no force push, no delete).
- Owner chose Option B for the 3 high advisories from `effect` 3.20.0 pinned inside `@prisma/config` 7.10.1 (GHSA-7589-6fvf-x4pw, no fixed Prisma release): accept the risk for now and keep the CI audit advisory. The `npm audit --omit=dev --audit-level=high` step now uses `continue-on-error: true`, so the report stays visible in the log but does not fail the job. Re-check at TASK-075.

**Not done / not checked**
- TASK-016 (preview deploy) is still open.
- No nonce middleware yet for CSP.

**Next unchecked task:** TASK-016 — deploy the skeleton to a preview URL, then Phase 2 starting at TASK-020.

## 2026-12-16 — Phase 1 tooling, env, logger, health endpoints, hooks, CI

**Done**
- TASK-011: Next.js 16.5.2 (App Router) + React 19.3.1 + TypeScript 5.9.3 strict (`noUncheckedIndexedAccess`), Tailwind CSS v4, ESLint 9 flat config with `eslint-config-next` and per-folder `no-restricted-imports` layer rules, Prettier. Folder layout from `ARCHITECTURE.md` section 3 kept.
- TASK-012: `src/lib/env.ts` validates every `.env.example` variable with Zod. Safe messages name the variable and never print values. Unit tests cover `LOG_LEVEL=debug` in production, reset token length, `_test` guard and `.env.example` sync (TC-30). Test bootstrap guard in `tests/setup/db.ts`.
- TASK-013: `src/lib/logger.ts` (JSON logs, request id, redaction, 200-char cap), `src/lib/errors.ts` (`AppError`, standard error mapper), `src/lib/http.ts` (no-store, `x-request-id`, 100 KB JSON body limit), `/api/health/live` and `/api/health` through `HealthService` + `healthRepository`. Tests for SEC-05, TC-29 helpers and health routes.
- TASK-014: `.githooks/pre-commit` (Prettier check, ESLint and gitleaks if installed) and `.githooks/commit-msg` (Conventional Commits, 72-char first line). Local clone enables with `git config core.hooksPath .githooks`. No new dependency added.
- TASK-015: `.github/workflows/ci.yml` (least permissions, Postgres 16 service `app_test`, generate → lint → typecheck → unit → integration → build → audit, separate gitleaks job) and `.github/dependabot.yml`. E2E job is added later with the first Playwright tests (TASK-071).
- TASK-017: security headers and CSP in `next.config.ts` (`poweredByHeader: false`, HSTS, nosniff, frame deny, referrer, permissions); DB-backed fixed-window rate limiter (`src/lib/rateLimiter.ts`, `src/repositories/rateLimitRepository.ts`) with heavy/mutate/read/reset buckets, reset cooldown, hashed keys, fail-open and `APP_ENV=test` bypass. Tests for SEC-04/TC-49.
- Prisma 7.10.1 with `@prisma/adapter-pg` set up early for the health check and rate limiter; schema holds only `rate_limit_bucket` until TASK-020. Generated client is in ignored `src/generated/`.

**Checks**
- `npm run lint` passed (also checked that a `zod` import in `src/domain` fails the layer rule).
- `npm run typecheck` passed.
- `npm run test:unit` passed: 4 files, 26 tests.
- `npm run test:integration` passed: 1 file, 2 tests (no database needed yet).
- `npm run build` passed (Next 16.5.2); it changed `tsconfig.json` `jsx` to `react-jsx` as required by Next.
- `npm audit --omit=dev --audit-level=high` still reports 3 high advisories from `effect` 3.20.0, pinned inside `@prisma/config` (Prisma tooling). No fixed Prisma release exists yet. The CI audit step will fail until upstream ships a fix or the owner approves an override.
- `gitleaks` is not installed on this machine, so the local pre-commit secret scan was skipped; CI runs it.

**Not done / not checked**
- TASK-016 (deploy skeleton) is blocked: the work is not committed or pushed (owner instruction) and no Vercel/database credentials are set.
- CSP uses `'unsafe-inline'` for scripts and styles because Next.js App Router injects inline scripts; a nonce middleware is still needed before submission.
- The scaffold page was not viewed in a browser.
- Nothing was committed (owner instruction).

**Next unchecked task:** TASK-016 — deploy the skeleton to a preview URL (needs owner push and hosting setup), then Phase 2 starting at TASK-020.

## 2026-12-16 — Phase 0 close and repository setup

**Deadline decided:** Thursday 17 Dec 2026, 23:59 IST. No HR confirmation (A-13 updated). The submission email must go out before this time.

**Done**
- TASK-003: deadline recorded in `docs/ASSUMPTIONS.md` A-13; PRD header, `RULES.md` section 15 and `docs/TASKS.md` schedule updated to match.
- TASK-010: git repository started on `main`, remote `origin` set to `https://github.com/NIdhihihi/Rosterly.git`.
- `.gitignore` added (`.env*` except `.env.example`, build output, test output, local tooling).
- `env.example` renamed to `.env.example` to match the docs.
- Empty folder layout from `ARCHITECTURE.md` section 3 created with `.gitkeep` files: `src/{app,components,features,services,domain,repositories,lib,types,utils}`, `prisma/`, `seed/`, `tests/{unit,integration,e2e,fixtures,static}`, `scripts/`.
- This build log added and listed in `PRD.md` section 11.

**Checks**
- `git status` shows only the intended files.
- No code exists yet, so no lint, typecheck or tests were run.

**Not done / not checked**
- Branch protection on `main` and the first push are manual owner steps.
- Hosting (TASK-016) is not set up.

**Next unchecked task:** TASK-011 — scaffold the Next.js app with strict TypeScript, ESLint + Prettier and layer import rules.

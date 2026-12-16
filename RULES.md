# RULES.md — Working Rules

> Rules for everyone (human or AI) who changes this repository. Read `AGENTS.md` first, then this file.
> If a rule here blocks a task, raise it with the owner instead of working around it.

---

## 1. Purpose and audience

This project is a take-home assignment with a fixed deadline. The goal is a **correct, deployed, explainable** roster tool, not a large product. Every rule below protects correctness, traceability or the deadline.

## 2. Source of truth and document ownership

| Topic | Owner file | Rule |
|---|---|---|
| What/why, scope, priorities | `docs/PRD.md` | Nothing is built unless it maps to an ID here. |
| Scheduling behaviour | `docs/DOMAIN_RULES.md` | **Wins over every other file** on scheduling. Never redefine a rule elsewhere. Change this file first. |
| How it is built | `docs/ARCHITECTURE.md` | Stack, layers, data model, API, env, CI. |
| UI | `docs/DESIGN.md` | Screens, tokens, states, accessibility. |
| Verification | `docs/TEST_PLAN.md` | Test IDs used in code and tasks. |
| Security | `docs/SECURITY.md` | Controls and checklist. |
| Seed data | `docs/SEED_DATA_SPEC.md` | Dataset contents and expected baseline. |
| Gap decisions | `docs/ASSUMPTIONS.md` | Decided answers (A-xx). |
| Architecture decisions | `docs/DECISIONS.md` | ADR log. |
| Work order | `docs/TASKS.md` | Phases and tasks. |

Rules:
- Change a rule in its owner file in the same commit as the code change.
- If two documents disagree, the owner file wins; fix the other file in the same commit.
- Do not create a second copy of a document.

## 3. Language and tone

- Plain English, short sentences, active voice. Code comments explain *why*, not *what*.
- User-facing text follows `DESIGN.md` section 10.
- Commit messages: Conventional Commits (`feat:`, `fix:`, `test:`, `docs:`, `chore:`, `refactor:`), imperative, ≤ 72 characters in the first line.
- Never write "TODO" without a task ID, e.g. `TODO(TASK-064)`.

## 4. Scope discipline

- Do the tasks in `docs/TASKS.md` in order. Do not add screens, libraries, services or features that are not in the PRD.
- No analytics, no login, no background jobs, no extra pages.
- Follow the time-cut order in `PRD.md` section 5 when the deadline is close.
- A feature is either complete (tested, documented) or not merged.

## 5. Architecture and import rules

These are enforced by ESLint (`no-restricted-imports` per folder) and reviewed:

1. `src/domain` imports only other `src/domain` files. No React, Next, Prisma, Node I/O, `process`, `fs`, or network. It must run in a plain Node test.
2. `src/repositories` is the only folder that imports `@prisma/client`.
3. `src/app` route handlers are thin: parse input with Zod → call a service → return the response. No business logic, no Prisma.
4. `src/services` orchestrate repositories and domain; they do not contain scheduling rules.
5. `src/features` and `src/components` never import repositories, Prisma or services. They call `fetch` against `/api/v1/*` (or receive data from server components that call services).
6. `src/lib` may use Node APIs; it never imports domain scheduling logic.
7. Seed files under `seed/` are data only and are never imported by runtime code (only by the seed runner and tests).
8. Scheduling outcomes are decided only in `src/domain`.

## 6. No hardcoding

- Business values come from the database (or seed): names, brands, process types, weekdays for offs, holiday dates, minimum staff, shift times, quotas, iteration limits, allocations, week start.
- Never write "Sunday", "Sundays off", a holiday date, a brand name or an employee name in `src/` logic. The only weekday names in code are UI display labels and ISO weekday helpers.
- The only numeric limits in code are input-safety limits from `ASSUMPTIONS.md` section D.
- The static scan (TC-36) must pass.

## 7. Data, validation and dates

- Every API input is parsed by a Zod schema from `src/types` (strict objects; unknown keys rejected). Handlers build explicit objects for writes; never pass a request body directly to a repository.
- Database constraints exist in Prisma migrations (unique, CHECK, FK). Do not rely on application checks alone.
- Dates are `YYYY-MM-DD` strings in the domain and `@db.Date` in Prisma. Build date lists with UTC-noon helpers in `src/lib/date.ts` to avoid timezone shifts. Never use `new Date()` inside `src/domain`. "Today" for the UI comes from `todayIn(timezone)`.
- Monets are not used in v1; allocation and staff are integers.
- Settings are read through `SettingsService` and validated; missing settings are an error, not a silent default. (Defaults exist only in seed data.)
- Mutations that touch rosters use transactions and the `expectedRevision` rule.

## 8. API rules

- Follow `ARCHITECTURE.md` section 7 exactly: paths, status codes, error shape `{ error: { code, message, details?, requestId } }`, `x-request-id`, `Cache-Control: no-store`, no stack traces to clients.
- Every list has a deterministic order and cursor pagination (limit ≤ 100).
- Never change a response shape that the UI or tests already depend on without updating both and the docs.

## 9. Testing rules

- Domain code is test-first (Phase 3). Each test title starts with its ID (`TC-12 ...`).
- A bug fix includes a test that failed before the fix.
- Do not weaken or skip assertions to make a build pass. Do not skip tests (`test.skip`) in committed code.
- Integration tests use `TEST_DATABASE_URL` through the guarded bootstrap; never point tests at a non-test database.
- Keep the seed baseline test (TC-31/TC-43) green. If the baseline must change, update `SEED_DATA_SPEC.md` first.

## 10. Git and commits

- `main` is always deployable. Work on a branch; keep commits small and focused.
- Never commit `.env`, tokens, database URLs or personal links. `.gitignore` covers env files, build output and test artifacts.
- Do not rewrite history on `main` during the submission window unless removing a leaked secret (and rotate the secret first).
- No `git push --force` on `main`.

## 11. Security rules

- Follow `SECURITY.md`. Never put `DEMO_RESET_TOKEN` in client code, logs, docs, screenshots or the demo video.
- Only `NEXT_PUBLIC_APP_URL` may use the `NEXT_PUBLIC_` prefix.
- No `dangerouslySetInnerHTML`. No raw SQL with interpolation.
- Escape CSV output per `SECURITY.md` section 3 (T7).
- Run the section 9 checklist of `SECURITY.md` before submission (TASK-074).

## 12. Dependencies and tools

- Pre-approved: Next.js, React, TypeScript, Tailwind CSS, Prisma, Zod, Vitest, Playwright, Testing Library, ESLint, Prettier, `tsx` (seed/scripts), the `@axe-core/playwright` package for accessibility checks, and `gitleaks` as a CI tool.
- Anything else needs a stated reason in the task and the owner's approval. Prefer no new dependency.
- Commit the lockfile and use `npm ci` in CI and builds.

## 13. Definition of Done

A task is done only when all of these are true:

1. The behaviour matches `DOMAIN_RULES.md` and the API matches `ARCHITECTURE.md`.
2. The named tests in `TEST_PLAN.md` exist and pass; `npm run lint`, `npm run typecheck`, `npm run test:unit` and `npm run test:integration` pass.
3. Input validation and error cases are handled (not only the happy path).
4. No business value was hardcoded (TC-36 passes).
5. Accessibility basics hold for UI work: labels, keyboard access, focus visible, no colour-only status.
6. Docs are updated in the same commit if behaviour, API, schema, seed or UI changed.
7. Security rules hold (no secrets, inputs validated, logs clean).
8. The change works in `npm run build` (not only in dev).
9. The owner can see what changed: one or two sentences in the final message, with anything not verified stated plainly.

## 14. Working with the owner

- Do the tasks in `TASKS.md` without asking for permission for each step.
- Ask only when a decision changes scope, changes a rule in `DOMAIN_RULES.md`, adds a dependency, or cannot be resolved from the docs.
- When asking, give 2–3 options with a recommendation and the trade-off in one line.
- If a task will not fit before the deadline, follow the cut order in `PRD.md` section 5 and say what was cut.
- Report honestly: say what you ran and saw, and what you could not check.

## 15. Time and deadline discipline

- The deadline is **Thursday 17 Dec 2026, 23:59 IST** for the complete, deployed app and the submission package (decided by the owner, `ASSUMPTIONS.md` A-13). Deploy early (TASK-016) and keep the public URL working every day.
- Deploy early (TASK-016) and keep the public URL working every day after that.
- Prefer a smaller correct feature over a larger untested one.

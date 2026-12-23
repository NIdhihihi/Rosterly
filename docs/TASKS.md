# TASKS.md

> Work one task at a time: Understand → Plan → Implement → Test → Review → Commit → Update docs.
> Tags: **[M]** must, **[S]** should, **[C]** could (see `docs/PRD.md`).
> Requirement ids refer to the PRD; test ids to `docs/TEST_PLAN.md`. Done = `RULES.md` section 13.
> TASK-073 is complete. Next unchecked task: **TASK-074** (Phase 7 — quality).

## Schedule (historical plan from the Wed 16 Dec 2026 start; Phases 0–3 are done)

| Day | Focus | Must be true at end of day |
|---|---|---|
| Wed 16 Dec | Phase 0 (docs done) → Phase 1 tooling, Phase 2 schema + seed, Phase 3 domain engine | Domain tests for TC-01…TC-43 pass; seed loads; skeleton deployed (TASK-016) |
| Thu 17 Dec | Phase 4 services/API, Phase 5 UI foundation, Phase 6 roster views, conflicts, changes, edit | A user can open the public URL, generate December 2026, see conflicts, apply a backup suggestion, preview and save a leave change, edit a day, publish/unpublish. E2E-01, E2E-02, E2E-03 pass |
| Thu 17 Dec night | Production deploy + DS-01…DS-07, TASK-092 video, TASK-090/091 README final, TASK-074 security checklist, TASK-094 repo checks, TASK-095 send email | App live, README final, email sent. **Deadline: Thu 17 Dec 2026, 23:59 IST** (A-13) |

If a day's "must be true" slips, apply the cut order in `PRD.md` section 5 and record what was cut in README. Never cut: generation, validation with explanations, five views, manual edit with re-validation, one change flow, publish gate, security controls S-01/S-02/S-04/S-05.

---

## Phase 0 — Decisions and document review (done)
- [x] **TASK-001 [M]** Review all documents; ADRs accepted; `docs/DECISIONS.md` final. (ADR-001, 002, 016 accepted 2026-12-16.)
- [x] **TASK-002 [M]** Review pass over the docs; contradictions and gaps resolved in owner files; `docs/ASSUMPTIONS.md` records A-01…A-24.
- [x] **TASK-003 [M]** Deadline decided by the owner on 2026-12-16 without HR confirmation: Thu 17 Dec 2026, 23:59 IST, recorded in `docs/ASSUMPTIONS.md` A-13. (SUB8)

## Phase 1 — Repository and tooling
- [x] **TASK-010 [M]** Create the repository; add `.gitignore` (`.env*` except `.env.example`); protect `main`; keep `README.md` (replace the FILL notes at submission), `RULES.md`, `AGENTS.md`, `TASKS.md`, `.env.example`, `docs/`, `seed/`, `prisma/`, `src/`, `tests/`. (SUB2) Owner: protect `main` on GitHub and make the first push.
- [x] **TASK-011 [M]** Scaffold the app exactly as `docs/ARCHITECTURE.md` section 3: strict TypeScript, ESLint + Prettier, folder layout, layer-boundary import rules. (ADR-001)
- [x] **TASK-012 [M]** Environment configuration (`src/lib/env.ts`) with Zod validation for every variable in `.env.example`: `LOG_LEVEL=debug` rejected in production; reset enabled requires a ≥ 32-character token; test URL guard (`_test` suffix, different from `DATABASE_URL`). `.env.example` stays in sync. (TC-30, SEC-03)
- [x] **TASK-013 [M]** Structured logger (`src/lib/logger.ts`) with request id (validated or generated), redaction and string caps; AppError + standard error mapper; `/api/health` and `/api/health/live`; `Cache-Control: no-store` and `x-request-id` helpers. (TC-29, SEC-05, SEC-09)
- [x] **TASK-014 [M]** Pre-commit hooks (lint/format on staged files, gitleaks); Conventional Commits documented.
- [x] **TASK-015 [M]** CI workflow per `docs/ARCHITECTURE.md` section 11 (least permissions, pinned actions, Postgres service container `app_test`). (TASK-094)
- [x] **TASK-016 [M]** Deploy the empty skeleton to a preview URL with a separate preview database to de-risk hosting early. Make sure `/api/health` works. (SUB1)
- [x] **TASK-017 [M]** Security headers in `next.config.ts` (HSTS, CSP, frame deny, nosniff, referrer, permissions, no `x-powered-by`); DB-backed rate limiter (`src/lib/rateLimiter.ts` + repository + `rate_limit_bucket` table; buckets and limits from `ARCHITECTURE.md` 7.6; disabled when `APP_ENV=test`); body size (100 KB) and batch/limit checks; CORS off. (SEC-01, SEC-04, TC-49)

## Phase 2 — Data model and seed
- [x] **TASK-020 [M]** Prisma schema and first migration for every table in `docs/ARCHITECTURE.md` section 4, with constraints and indexes (including `rate_limit_bucket`, nullable `audit_entry.roster_id`, checks for shifts, overrides, comp-off partial unique). (W1, TC-45)
- [x] **TASK-021 [M]** Repository layer per entity (only layer touching Prisma) incl. transaction helpers, advisory-lock helper for reset/generate.
- [x] **TASK-022 [M]** Seed runner and `seed/seed-dataset.ts` exactly per `docs/SEED_DATA_SPEC.md` (15 brands, 12 single-resource, 3 multi, 34 employees, 5 pods, 4 process types, 3 calendars, 4 overrides, 3 holidays, 10 leaves, 3 comp-offs, 2 unavailability, all 9 settings). Seed checks TC-31 written in this phase. (S1–S3, A1–A7)

## Phase 3 — Domain engine (pure, test-first)
- [x] **TASK-030 [M]** Domain types, enums, canonical sort helpers, message catalogue (`domain/messages.ts`) and `describeConflict`. (TC-14, TC-42)
- [x] **TASK-031 [M]** `resolveRequirements` (effective requirement). (B1–B5) (TC-04–TC-09)
- [x] **TASK-032 [M]** `resolveLockedEntries` (section 4 rows 1–3, 5–6) and day-status resolution incl. row 4 cover-only employees, fixed/flexible rules. (C2.3, C2.4, HC-02) (TC-05, TC-06, TC-39)
- [x] **TASK-033 [M]** `computeCoverage` + brand status + resource model. (C3, section 12) (TC-32)
- [x] **TASK-034 [M]** `validate` with all ten conflict codes, causes, rollup rules, publish-gate rule (non-rollup errors only), canonical ids, scoped validation. (D1–D8) (TC-01–TC-03, TC-10–TC-15, TC-38, TC-41, TC-42)
- [x] **TASK-035 [M]** `generate`: locked entries, fixed offs, flexible offs with slack/cover feasibility, backup cover, fill, bounded repair loop, three modes. (W4, C1–C5, O2, B6) (TC-16, TC-17, TC-20, TC-33, TC-37, TC-43)
- [x] **TASK-036 [M]** `suggest` with dry-run validation, ranking, candidate pool (incl. backup-only employees), request descriptors, `MANUAL_ESCALATION`. (O4, F2) (TC-27)
- [x] **TASK-037 [M]** `analyzeImpact` with verdicts `MAINTAINED`/`DEGRADED`/`BREACHED` and reasons. (F1–F4, D5) (TC-24, TC-26, TC-44)
- [x] **TASK-038 [S]** Fairness tie-breaker in flexible-off ranking and repair. (O1) (TC-21)
- [x] **TASK-039 [M]** Determinism, canonical ordering and incremental-versus-full parity tests. (TC-16, TC-38, TC-42)

## Phase 4 — Services and API
- [x] **TASK-040 [M]** API conventions: Zod schemas (strict), error shape, status codes incl. 405/413/429, cursor pagination, request-id, no-store, input limits. (TC-29, TC-47, TC-49)
- [x] **TASK-041 [M]** Configuration endpoints: pods, employees, brands, process-types, processes, calendars, requirement-overrides, assignments, holidays, settings; ChangeApplier flow (recompute locked entries, impact report, revert PUBLISHED to DRAFT, audit); employee deactivation rules. (W1, W2, A8, S5, O10) (TC-22, TC-23, TC-25, TC-45, TC-48)
- [x] **TASK-042 [M]** Availability endpoints: leaves, comp-offs, unavailability with status and impact flow. (W3, F4, A-14, A-19) (TC-25, TC-26, TC-44)
- [x] **TASK-043 [M]** Roster endpoints: `GET /rosters`, generate (all modes, `expectedRevision`), get with filters, entries edit with delta and `LOCKED_ENTRY`, covers add/remove, validate, publish gate, unpublish, suggestions, impact-preview, audit list. (W4–W8, E7) (TC-18, TC-19, TC-40, TC-46, TC-47)
- [x] **TASK-044 [S]** CSV export with formula neutralisation and safe headers. (O8) (TC-28, SEC-06)
- [x] **TASK-045 [M]** Operator demo reset: `POST /api/admin/demo-reset` (bearer, hashed constant-time compare, limits, cooldown, advisory lock, one transaction, audit row) + `scripts/demo-reset.ts` (`npm run demo:reset`). No UI button. (SUB1, SEC-02) (TC-34)
- [x] **TASK-046 [S]** `autoRepairOnInputChange` behaviour after saved changes. (O3)
- [x] **TASK-047 [M]** Integration tests for every endpoint (TC-22, 23, 25, 29, 30, 31, 34, 40, 45, 46, 47, 48, 49) and SEC-01…SEC-10. (DB-backed suites skip until `TEST_DATABASE_URL` is set.)

## Phase 5 — UI foundation
- [x] **TASK-050 [M]** Design tokens, base components, `/design` page showing all states, component tests with Testing Library. (`docs/DESIGN.md`)
- [x] **TASK-051 [M]** App shell, demo banner, navigation, month selector (existing months + any month), dashboard, error/empty states, 409 reload dialog, 429 banner.
- [x] **TASK-052 [M]** Team and pods screens. (A2, A5, B6, O2)
- [x] **TASK-053 [M]** Brands, processes, assignments screens. (A3, A4, A6, A8)
- [x] **TASK-054 [M]** Rules screens: calendar profiles, holidays, requirement overrides, settings. (B1–B5)
- [x] **TASK-055 [M]** Availability screens with approval status and impact preview. (W3, F4)

## Phase 6 — Roster experience
- [x] **TASK-060 [M]** Roster grid with generate dialog, result summary, company-wide view. (E1, C3)
- [x] **TASK-061 [M]** Pod, brand (coverage matrix + people), process and employee views from the shared read model. (E2–E5) (TC-32)
- [x] **TASK-062 [M]** Day inspector and process-day inspector (edit, cover add/remove, locked note, delta). (E6)
- [x] **TASK-063 [M]** Conflicts page/panel with explanations, causes, rollup section, filters, suggestions and apply. (W6, D1–D8, C5)
- [x] **TASK-064 [M]** Manual edit with live validation delta; publish/unpublish with gate messaging; History (audit) drawer; Validate button. (W7, E7)
- [x] **TASK-065 [M]** Change lab: preview, verdict cards, reasons, cross-brand note, save with DRAFT banner, apply suggestions. (F1–F4, W8)
- [x] **TASK-066 [S]** CSV export UI. (O8)
- [x] **TASK-067 [M]** Responsive and mobile layouts for roster and conflicts (375/768/1440). (DESIGN 8)

## Phase 7 — Quality
- [x] **TASK-070 [M]** Complete tests per `docs/TEST_PLAN.md`: TC-01…TC-49 (domain + API) and SEC-01…SEC-10. Audit in `TEST_PLAN.md` section 13; edge fixture, static scans and component TC mapping added. TC-35 deferred to TASK-072; live SEC-01 headers and full built-bundle SEC-02 grep deferred to TASK-071.
- [x] **TASK-071 [M]** End-to-end flows E2E-01 … E2E-07. Added production-server Playwright setup with guarded test database seed/reset helpers, `tests/e2e/flows.spec.ts` (E2E-01…E2E-07), and live security checks in `tests/e2e/security.spec.ts` (SEC-01 headers, SEC-02 built-bundle token scan, SEC-07 HTML rendering). Also closed UI gaps found by the flows: process-day inspector, month validation/not-found, human-readable conflicts and change lab, conflict CSV link, and accessible coverage links.
- [x] **TASK-072 [M]** Accessibility pass and axe check. (TC-35) Added `tests/e2e/a11y.spec.ts` with axe on main routes and dialogs, keyboard-only flow, no-colour status and 375 px no-sideways-scroll checks. Fixed cell and coverage-link accessible names (axe `label-content-name-mismatch`), missing filter select labels, missing `h1` on Changes, dialog focus restore, and silent roster refresh after edits so focus stays on the grid cell. Kept native button cells instead of `role="grid"` (DESIGN 9 updated). Manual screen-reader and visual colour checks remain for the owner.
- [x] **TASK-073 [M]** Hardcoding scan and a fresh-session review against `docs/DOMAIN_RULES.md`. (TC-36) Ran `tests/static/no-hardcoding.test.ts` (4 tests passed) and reviewed all `src/domain` files plus validation calls in services against DOMAIN_RULES sections 3–13. Fixed two rule deviations: a cover on a non-operating date no longer counts in coverage `available` (A-08), and generator backup-cover ranking now uses the section 11 SC-04 changed-entry tie-break. Step 8 repair loop cover removal was reviewed and left unchanged: no reachable scenario can use it (a cover is attached to an off only when no slack-feasible day exists in the segment, and the loop only moves offs inside the same segment). Added/updated TC-15 and TC-33 tests.
- [ ] **TASK-074 [M]** Security checklist in `docs/SECURITY.md` section 9 in a fresh session. (SEC-01…SEC-10)
- [ ] **TASK-075 [M]** Dependency audit (`npm audit --omit=dev --audit-level=high`) and automated update PRs.
- [ ] **TASK-076 [M]** Measure generation and validation time on the seed dataset; record the numbers in README.
- [ ] **TASK-077 [M]** Sanity check: deliberately break one domain rule and confirm a test fails; restore. Record in the PR.
- [ ] **TASK-078 [M]** Document consistency check: every rule in `DOMAIN_RULES.md` matches the code; README Q1–Q8 match the final implementation; `.env.example` matches env schema.

## Phase 8 — Deploy
- [ ] **TASK-080 [M]** Preview deployment: full manual QA (`docs/TEST_PLAN.md` section 10).
- [ ] **TASK-081 [M]** Production deployment; production database separate from preview; backups enabled; billing alerts set; production env vars set (reset disabled unless needed). (SUB1)
- [ ] **TASK-082 [M]** Production QA on the live URL, including DS-01 … DS-07.
- [ ] **TASK-083 [M]** Rehearse a rollback once and document it in the README. (`docs/ARCHITECTURE.md` section 11)
- [ ] **TASK-084 [M]** Test a database restore once; document the result in the README.
- [ ] **TASK-085 [S]** Refresh the public demo with seed data and verify the baseline once more right before sending the submission.

## Phase 9 — Submission package
- [ ] **TASK-090 [M]** Final README: replace FILL notes (live URL, demo video link, timing numbers); verify setup steps on a clean clone; verify Q1–Q8 against final implementation. (SUB2, SUB6)
- [ ] **TASK-091 [M]** Approach note finalised in README (2–3 sentences for the email). (SUB4)
- [ ] **TASK-092 [M]** Record the 3–5 minute demo video: generation, different brand schedules, conflict detection, one change (single-resource) and the multi-employee verdict. No secrets or env screens on screen. (SUB3)
- [ ] **TASK-093 [M]** Make the LinkedIn profile public and verify the link while logged out. (SUB5)
- [ ] **TASK-094 [M]** Repository public; no secrets anywhere in history; README renders; `.env.example` complete. (SUB2)
- [ ] **TASK-095 [M]** Send the submission email using the private `SUBMISSION_CHECKLIST.md` (outside the repo). (SUB7)
- [ ] **TASK-096 [M]** Update the Career Tracker with the submission date and links.

## Cut list (in order) if time runs short
1. TASK-083 / TASK-084 (rollback and restore drills — document the intended procedure instead)
2. TASK-066 / TASK-044 (CSV export — keep the core flow)
3. TASK-038 (fairness tie-breaker — generator stays deterministic)
4. TASK-046 (`autoRepairOnInputChange` — setting stays, default false)
5. TASK-062 History drawer and audit list API (audit still written)
6. E2E-04…E2E-07 (keep E2E-01, 02, 03)
7. `ADD_ASSIGNMENT` suggestions (keep `BACKUP_COVER` and `MANUAL_ESCALATION`)

Never cut: core generation and validation, five views, manual edit with delta, one change flow, publish gate, security controls in `SECURITY.md` section 2.

## Deferred (documented in README, "If I had one more week")
Approval workflows (O6) · notifications (O7) · alternative plan comparison (O5) · AI-assisted explanations (O9) · Google Sheets export · authentication and roles · overnight shifts · shift preferences · preferred leave dates · analytics.

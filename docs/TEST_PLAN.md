# TEST_PLAN.md — Smart Roster Management System

> Owns: how the system is verified. Rules under test are in `DOMAIN_RULES.md`; API in `ARCHITECTURE.md` section 7; seed baseline in `SEED_DATA_SPEC.md`; security checks in `SECURITY.md`.
> Requirement IDs (W/A/B/C/D/E/F/S/T/O/SUB) and Q IDs are from `PRD.md`.
> `TC-01…TC-49` and `E2E-01…E2E-07` are the test IDs used by `TASKS.md`; `SEC-01…SEC-10` are security tests; `DS-01…DS-07` are deployment smoke checks.

---

## 1. Strategy

| Level | Tool | Scope | When |
|---|---|---|---|
| Unit (domain) | Vitest | Pure engine: resolvers, coverage, validator, generator, suggestions, impact. No database, no I/O. | Every change |
| Integration | Vitest + real PostgreSQL | Repositories, services, route handlers, constraints, transactions, revision locking, rate limits. | Every change |
| Component (UI) | Testing Library | Forms, conflict card, roster cell, day inspector, delta display, change lab. | For UI logic |
| End-to-end | Playwright | 7 user flows on a seeded test database. | CI separate job, before deploy |
| Security | Vitest integration + static checks | `SEC-01…SEC-10` | Before deploy |
| Non-functional | axe-core, static scan, timing script | Accessibility, hardcoding, performance | Phase 7 |
| Deployment smoke | Manual on preview and production | `DS-01…DS-07` | TASK-080, TASK-082 |

**Test environment:** `APP_ENV=test` and `TEST_DATABASE_URL`. The guard in `tests/setup/db.ts` and the env schema refuse to run if `TEST_DATABASE_URL` equals `DATABASE_URL` or its database name does not end in `_test`. Tests truncate tables between suites in the test database only. Never `migrate reset` on a shared or production database. Rate limiting is disabled when `APP_ENV=test` so tests are not flaky; `SEC-04` enables it explicitly via an option.

**Test-first:** domain code in Phase 3 is written after its tests. Every bug found later gets a new test named after the bug.

**Naming:** test files `tests/unit/domain/<area>.test.ts`, `tests/unit/components/<area>.test.tsx`, `tests/integration/<area>.test.ts`, `tests/e2e/<flow>.spec.ts`. Each test title starts with its ID, e.g. `TC-12 de-duplicates ...`. Component tests run under jsdom and start with their task ID (`TASK-050 ...`) until TASK-070 maps them to a TC ID. They import `tests/setup/dom.ts` for the jest-dom matchers and cleanup.

---

## 2. Test data

| Dataset | Purpose |
|---|---|
| `tests/fixtures/mini.ts` | 4 employees, 2 brands, 2 pods, hand-checkable values. Most domain and API tests. |
| `tests/fixtures/edge.ts` | Edge cases in section 5 (to be added with TASK-070; edge cases are inline in the domain suites until then). |
| `seed/seed-dataset.ts` | Realistic dataset; seed checks (TC-31) and E2E. Spec: `SEED_DATA_SPEC.md`. |

Rules: fixtures are plain typed objects, not database dumps. Dates are fixed (December 2026). No test reads the real clock. Timezone-sensitive UI tests set the `timezone` setting.

---

## 3. Domain unit tests

### Requirements and locked entries (TASK-031, TASK-032)

- **TC-04** "Every day including holidays" profile: operates on all 7 weekdays and on public holidays; `requiredStaff` = default unless overridden. (B1)
- **TC-05** "Every day except holidays": `operates = false` on a holiday. An employee with no operating regular process gets `PUBLIC_HOLIDAY` (INPUT_LOCKED) even when the weekday is also a non-operating weekday (row 5 before row 6). An employee whose process operates on the holiday is scheduled normally. (B2, B7, C2.3)
- **TC-06** Resolution rows 1–3 and 5–6: approved leave → `LEAVE`; approved comp-off → `COMP_OFF`; unavailability → `UNAVAILABLE`; calendar-derived → `PUBLIC_HOLIDAY`/`NON_OPERATING`; all with origin `INPUT_LOCKED`. REQUESTED, REJECTED, CANCELLED leave/comp-off are ignored. Overlapping inputs: leave wins over comp-off, comp-off over unavailability. (C2.4, HC-02, A-14)
- **TC-07** "Sundays and holidays off": Sunday (ISO 7) false, holidays false, all other weekdays true; independent of locale. (B3)
- **TC-08** Effective requirement order: DATE override beats WEEKDAY override beats holiday closure beats profile flag; `minStaff` DATE beats WEEKDAY beats default; `operates = false` gives `requiredStaff = 0`. (B4, B5)
- **TC-09** Two processes of one brand with different profiles and minimums resolve independently; a `minStaff = 0` override on an operating day gives required 0 and coverage `NOT_REQUIRED`. Inactive process/brand produces no requirements. (B4, C4, A-22)
- **TC-39** Section 4 rows 4–10: a backup-only employee is `NON_OPERATING`/`PUBLIC_HOLIDAY` without a cover; a cover makes that date `WORKING` with the cover's origin; removing the cover reverts it. A cover on an employee with regular processes does not change their status. Fixed off (row 7) only on non-locked dates and only for employees with a regular process. A fixed weekday falling on a holiday or non-operating day gives the locked status, not `WEEKLY_OFF`. Locked entries reject manual change. (HC-02, A-01, A-03, A-16)

### Coverage (TASK-033)

- **TC-32** Coverage matrix: `available` counts distinct WORKING employees with a regular assignment to the process or a cover on that date; backup-only assignments are not counted; allocation does not change head count; statuses `NOT_REQUIRED`, `GAP`, `AT_MINIMUM`, `COVERED` match section 5; brand status is the worst process status; the five view selectors return values identical to the matrix. (C3, A-08, A-19)

### Validator and conflicts (TASK-034)

- **TC-01** `NO_COVERAGE` when a process requires staff and `available = 0`; ERROR, requirementRef `HC-01`. (D1, D4)
- **TC-02** `CROSS_BRAND_GAP` rollup: one employee's non-working status causes shortfalls in two or more brands on the same date → one rollup per (date, employee) with `isRollup = true`, sorted `brandIds`, not counted in severity counts, not blocking publish. Underlying shortfall conflicts exist. One brand only → no rollup. (D5, C-02)
- **TC-03** `BELOW_MINIMUM` when `0 < available < required`; causes list every non-working assignee with type `WEEKLY_OFF`/`LEAVE`/`COMP_OFF`/`UNAVAILABLE`; weekly-off-versus-coverage and leave-versus-coverage both explained. (D3, D4)
- **TC-10** `OVERLAPPING_ASSIGNMENT` (HC-05): overlapping shifts summing > 100 → ERROR; sum = 100 allowed; non-overlapping shifts allowed; process with no shift window overlaps all; covers are obligations; backup-only assignments are not; a cover on a non-operating process is ignored for HC-05 and raises `COVER_NOT_REQUIRED`. (D2, A-08)
- **TC-11** `UNSTAFFED_PROCESS` for an active process with no active regular assignment; inactive process gives nothing; assignments to inactive employees do not count (HC-06). (D1)
- **TC-12** `INFEASIBLE_REQUIREMENT` when required exceeds active regular assignees. De-duplication: only-cause `NOT_ASSIGNED` → only this conflict; absences also contribute → shortfall conflict with all causes plus this one if deficit > 0; never two conflicts with the same (code, scope). (C5, D4, D6, A-04)
- **TC-13** `PREFERENCE_VIOLATED` is WARNING and never blocks publish. (D7, SC-01)
- **TC-14** An unresolvable conflict stays ERROR with at least one `MANUAL_ESCALATION` suggestion; never hidden or auto-dismissed. (D8)
- **TC-15** `COVER_NOT_REQUIRED` WARNING for a cover on a process/date with effective required 0 or not operating. `SINGLE_POINT_OF_FAILURE` INFO: one per single-resource brand per month that has an operating process with required staff > 0; not emitted for multi-resource or unstaffed brands; not per date. INFO never blocks publish. (D6, F4, D5)
- **TC-41** Cross-brand details: an employee serving two brands who takes leave produces shortfalls in both, both causes name the employee, one rollup; a single-brand employee gives no rollup. (D5)
- **TC-42** Scope isolation: validation for month M ignores dates outside M; conflict ids are canonical strings per DOMAIN_RULES section 13, identical across runs and input orderings, and differ when code/scope/date/causes differ; input array shuffling does not change the result. (C1, determinism)
- **TC-38** Incremental parity: for seeded edit sets, the scoped validation delta equals full validation before and after, restricted to the affected employees, processes and dates. (W7)

### Generator (TASK-035, TASK-038, TASK-039)

- **TC-16** Determinism: generate twice from the same state → identical entries, covers, conflicts, coverage and summary in the same order; shuffling input arrays changes nothing. (C1, determinism)
- **TC-17** HC beats SC: on a coverage-critical day the off moves to another feasible day and `PREFERENCE_VIOLATED` is raised when the preferred day is infeasible; when feasible, the preferred day is used. (D7, SC-01)
- **TC-18** Manual edit: toggle WORKING ↔ WEEKLY_OFF returns the delta, persists with DRAFT (if needed), revision + 1, origin MANUAL, one audit entry; editing a locked or non-editable day is rejected with 422 `LOCKED_ENTRY` and saves nothing; adding a cover for a backup-only employee sets their day to WORKING; removing it reverts the day. (W7, E7, HC-02, A-01)
- **TC-19** Publish gate: publish with any non-rollup ERROR → 422 `ROSTER_NOT_PUBLISHABLE` with conflicts and no state change; with only WARNING/INFO/rollup → `PUBLISHED`, `published_at` set, revision + 1, audit. Unpublish → `DRAFT`, `published_at` cleared, revision + 1; unpublish on DRAFT → 409 `CONFLICT`. (section 7)
- **TC-20** Modes: `FULL` rebuilds everything non-locked and discards MANUAL; `PRESERVE_MANUAL` keeps locked and manual entries; `REPAIR_WINDOW` changes only non-locked, non-manual entries inside the window/employee set and keeps the rest; invalid window (missing, outside month, from > to) → 400. (W8, C1)
- **TC-21** Fairness: equal preference and feasibility → lowest team-wide off count on the date first, then highest remaining slack, then earliest date; offs balance across employees over the month; tie-break ends with employee code then id. (O1, SC-02)
- **TC-33** Generator backup cover: with `generatorUsesBackupCover = true`, a coverable day gets a cover only from an eligible candidate (same ProcessType, active, no locked absence, HC-05 passes with default allocation, including backup-only employees on NON_OPERATING days); with the setting false the step is skipped and a quota violation may be raised; the chosen candidate follows the section 11 ranking. (HC-03, 8.3)
- **TC-37** Repair loop: bounded by `maxRepairIterations` (tests with 0 and small values); stops when no move improves the error count; deterministic; never infinite. (section 8 step 8)
- **TC-43** On the seeded dataset, a fresh FULL generate produces exactly the baseline in `SEED_DATA_SPEC.md` section 7 (5 ERRORs of the listed codes, 12 INFO, no unexpected ERROR codes); every flexible employee meets HC-03 for every week segment or has an explicit `WEEKLY_OFF_QUOTA_VIOLATION`; fixed offs are kept and flagged, never moved; flexible offs never create a gap by themselves. (HC-01, HC-03, HC-04)

### Suggestions and impact (TASK-036, TASK-037)

- **TC-27** Suggestions: every option is dry-run validated with an ERROR/WARNING delta; ranking is fewest resulting ERRORs → same pod → same brand → lightest cover load in the week segment → fewest changed entries → employee code → id; at most `suggestionsPerConflict`; `MANUAL_ESCALATION` when no automatic fix; applying a descriptor through the normal API produces exactly the previewed delta; backup-only candidates are accepted; an overlapping shift candidate that fails HC-05 is excluded. (O4, F2, A-01, A-18)
- **TC-24** Impact preview: leave for a single-resource employee on a required day → brand verdict `BREACHED`, added shortfall conflicts with causes, at least one `BACKUP_COVER` suggestion; preview writes nothing (no roster, no audit). (F1, F2, D5)
- **TC-26** Impact preview verdicts: absent employee with no replacement → `BREACHED`; a third employee sharing the process keeps coverage → `MAINTAINED`; with surplus staff (available > required) one person off → `DEGRADED`; a process that was already `AT_MINIMUM` and stays so → `MAINTAINED`; brand not affected → `MAINTAINED` with empty reasons. (F3, A-06)
- **TC-44** Revert scope: an approved leave in December reverts a PUBLISHED December roster to DRAFT (revision + 1) and leaves a PUBLISHED January roster untouched; cancelling the leave recomputes the locked day; a change with no affected date returns an empty impact and touches no roster. (W8, F4, A-05)

### Input validation and data safety (TASK-040)

- **TC-47** Month/date/id validation: `2026-13`, `2026-00`, `2026-02-30`, month outside 2020-01…2035-12, invalid id (for example an id with spaces or `/`; safe seed ids and UUIDs are valid), weekday 8, allocation 0/101, negative min staff, quota 8, limit 0/101, malformed cursor → 400 `VALIDATION_ERROR`; generating with no active employees → 400; `GET /rosters` lists existing months; unknown month roster → 404. (API conventions, A-21, A-23)
- **TC-45** Database constraints: unique (roster_id, employee_id, date) (HC-07); unique (employee_id, process_id); unique holiday date; unique roster month; unique (employee_id, date) for unavailability and non-cancelled comp-off; CHECK allocation 1–100, weekdays 1–7, leave end ≥ start, shift end > start (both or neither), quota 0–7, min staff ≥ 0, override has at least one of operates/min_staff and exactly one matching date/weekday; FK restrict blocks deleting referenced rows (409 at API). (data integrity, A-07, A-10)
- **TC-46** Audit trail: one entry per roster mutation and per saved change with kind, summary, payload, actor "demo", roster id; newest-first API order with cursor; the API exposes no update or delete for audit entries. (A-24)
- **TC-48** Employee deactivation: deactivating an active pod lead → 409 with message; deactivating an employee removes their entries and covers from all rosters, recomputes and returns impact, reverts touched PUBLISHED rosters; employee is excluded from coverage and validation afterwards; reactivation affects only a later generate/repair. (A-09)

---

## 4. API integration tests (TASK-041 … TASK-047)

- **TC-22** CRUD for pods, employees, brands, process types, processes, calendars, requirement overrides, assignments, holidays, settings: create/read/update/delete; invalid input → 400 with standard error shape and nothing saved; duplicates/FK restrict → 409; missing → 404; delete unreferenced → 204; referenced → 409. (W1, A8, S5)
- **TC-23** Add a brand, pod, process type, process, calendar, employee and assignment through the API with no code change; next generate includes them and validates them. (O10, S5)
- **TC-25** Approving a leave persists it, recomputes INPUT_LOCKED entries for every touched roster month, validates, returns impact, reverts PUBLISHED to DRAFT, increments revision and writes audit; rejecting/cancelling recomputes back; saved config changes (assignment, holiday, override, calendar, settings) behave the same; multi-month leave touches both rosters. (W3, F4, W8)
- **TC-29** Every endpoint: success and error paths; standard error shape `{ error: { code, message, details?, requestId } }`; status codes 400/403/404/405/409/413/422/429/500; `x-request-id` present; `Cache-Control: no-store`; pagination order and cursor behaviour; no stack traces in any error body. (API conventions)
- **TC-30** Environment validation: missing/malformed variable stops startup with a clear message (no value printed); `LOG_LEVEL=debug` rejected in production; `DEMO_RESET_ENABLED=true` without a ≥ 32-character token fails startup; `TEST_DATABASE_URL` equal to `DATABASE_URL` or not ending in `_test` fails; `.env.example` lists every variable and has no real values. (reliability, SEC-03)
- **TC-34** Demo reset: disabled → 403 even with a token; enabled with missing/wrong token → 403; valid bearer token → data replaced with the seed dataset in one transaction, audit entry written, response counts correct; second call within the 60 s cooldown → 429; token never echoed in logs or response. (SUB1, SEC-02)
- **TC-40** Revision lock: edit, cover add/remove, generate (existing roster), publish, unpublish with stale `expectedRevision` → 409 `CONFLICT` with `details.currentRevision`, nothing saved; missing `expectedRevision` where required → 400; correct revision succeeds and increments. (concurrency)
- **TC-49** Request hardening: JSON body > 100 KB → 413; more than 500 entry changes → 400; unknown route under `/api` → 404 standard shape; wrong method → 405; non-JSON content type on a JSON mutation → 400; no CORS wildcard header present. (SEC-10)
- **TC-31** Seed dataset checks: all 11 assertions in `SEED_DATA_SPEC.md` section 8, including the December 2026 baseline. (S1–S3, A1–A7)

---

## 5. Edge-case set (`tests/fixtures/edge.ts`, planned for TASK-070)

| Case | Expected |
|---|---|
| Month starts mid-week, flexible quota 2, first segment 2 days | Required rest for that segment = `floor(2 × 2 ÷ 7)` = 0; full weeks = 2 |
| Employee took an off in the previous month on the same calendar week | Not counted in the segment inside this month (A-17) |
| Flexible employee alone on a 365-day process in a single-resource brand | Off via backup cover, or `WEEKLY_OFF_QUOTA_VIOLATION` ERROR; never a silent gap |
| Fixed off weekday on a public holiday | `PUBLIC_HOLIDAY`, no error, not moved (A-03) |
| Fixed off weekday on an operating day with min staff 1 and sole employee | Off kept, `NO_COVERAGE` flagged, not moved (HC-04) |
| 29 February in a leap year; 31-day month | All days covered, no date overflow |
| Employee with two brands off on a day both need them | Off only if both keep coverage; else backup or flag; rollup when both gap |
| Cover on a day the process does not operate | `COVER_NOT_REQUIRED` WARNING; coverage `NOT_REQUIRED`; ignored by HC-05 |
| Manual off on a LEAVE day | 422 `LOCKED_ENTRY`, nothing saved |
| Leave 30 Jan–3 Feb with January and February rosters | Both months' locked entries update; both revert if published |
| Override `minStaff: 0` with a cover present | `COVER_NOT_REQUIRED` |
| Two processes, no shift window on one, 60% + 50% | `OVERLAPPING_ASSIGNMENT` |
| Shift 22:00–06:00 saved | Rejected by validation (end must be after start) (A-07) |
| Deactivated pod lead | 409 until a new lead is set (A-09) |
| Two approved leaves overlapping | Allowed; one `LEAVE` status; no error (A-14) |
| Two employees at 50% each on one process, required 2 | `available = 2` → `AT_MINIMUM` (heads, A-19) |
| Manual edit on an employee whose status is GENERATED WORKING → WEEKLY_OFF, then generate FULL | Manual off is replaced according to quota (FULL discards MANUAL) |
| Backup-only employee gets a manual cover, then it is removed | `NON_OPERATING` restored |
| `PATCH /entries` with one locked row among valid rows | Whole request rejected, nothing saved |
| Body with unknown extra fields | Rejected (Zod strict) or stripped — pick strict and test it |
| Name containing `<script>alert(1)</script>` | Rendered as text everywhere (SEC-07) |

---

## 6. UI component tests

- Roster cell renders letter, icon and full accessible name including origin; locked cells open the inspector with the toggle disabled.
- Day inspector announces the delta with `role="status"`.
- Conflict card shows explanation, causes, severity, suggestion list and apply states (idle, loading, error, success).
- Publish button disabled with a reason when errors exist; enabled with only warnings/info/rollups.
- Change lab: Preview writes nothing; Save is disabled until the current form was previewed; verdict card labels match codes.
- Form: server Zod error maps to the field; error summary receives focus.
- Month selector rejects invalid input; shows existing months from `GET /rosters`.
- Audit drawer renders newest first and loads more.

---

## 7. End-to-end flows (Playwright, TASK-071)

Setup: production build, test database seeded with `seed-dataset`, one worker, generated December 2026 roster through the UI where needed. Use accessible roles and labels, not test ids only.

- **E2E-01** Open `/` → no roster state → Generate December 2026 (FULL) → result dialog shows 5 errors → View conflicts → switch Company, Pod, Brand, Process, Employee views; compare cells of one employee across views (same status); `GET /rosters/2026-12` conflict list matches baseline. (E1–E5, C1, C3)
- **E2E-02** Click a flexible WORKING cell on a single-resource employee → set weekly off → delta shows added errors, Publish disabled → set back to working → delta removes them → edit a locked LEAVE cell → toggle disabled and explanation shown; Publish blocked with errors; resolve or use a test month without errors → publish → badge PUBLISHED; unpublish → DRAFT. (E7, W7, publish gate, A-16)
- **E2E-03** Conflicts → open Bloom & Co CS 10 Dec → explanation + suggestion Priya Sen → Apply → conflict disappears, grid cell shows cover badge; Change lab → add APPROVED leave for Diya Nair on 16 Dec → Preview → Kaya Care `BREACHED` with 16 Dec CS → Save → DRAFT banner, conflict in list → leave the conflict open. (F1, F2, O4)
- **E2E-04** Configure: add a new active employee to Pod Alpha with a 50% regular assignment to NovaSkin CS (now 3 available, 2 required → `COVERED`) → Change lab: unavailability for Meera Iyer on 17 Dec → Preview → NovaSkin `DEGRADED` (2 of 2 on CS) with reasons → Save → roster DRAFT; conflict delta shows no shortfall. (F3)
- **E2E-05** Configure: add a brand, process type, process with a new calendar profile, employee and assignment through the UI → generate January 2027 → new brand appears with coverage and cells. (A8, S5, O10)
- **E2E-06** Conflict filters by severity, brand and date work; rollup section is separate and not counted; day inspector on a GAP cell lists causes; audit drawer lists recent actions. (W6, E6, A-24)
- **E2E-07** Export roster CSV and conflicts CSV: headers correct, row count matches the grid, formula prefix neutralised; invalid month in URL shows a not-found page; History drawer loads more entries. (O8, A-24)

---

## 8. Security tests (SEC-01 … SEC-10)

Automated where possible; manual items marked M. The full checklist is `SECURITY.md` section 9.

- **SEC-01** (integration) Every response on `/` and `/api/*` carries `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, a CSP that contains `frame-ancestors 'none'` and `object-src 'none'`, `Referrer-Policy`, `Strict-Transport-Security` (on production-like build) and no `X-Powered-By`; CSP has no `unsafe-eval` in production.
- **SEC-02** (integration) Demo reset rules: see TC-34 plus token comparison is constant-time via hash (code review M) and the token is not present in any built client bundle (`grep -r DEMO_RESET_TOKEN .next/static` returns nothing).
- **SEC-03** (integration) Test DB guard: bootstrap throws when `TEST_DATABASE_URL` equals `DATABASE_URL` or the database name lacks `_test`; `prisma migrate reset` is never invoked without the guard (code review M).
- **SEC-04** (integration) Rate limits: 21st heavy call in a minute → 429 with `Retry-After`; 6th reset attempt in 15 min → 429; limits disabled when `APP_ENV=test` unless enabled by option; rate-limit keys do not contain raw IPs (hashed).
- **SEC-05** (unit) Log redaction: objects with `password`, `token`, `authorization`, `secret`, `databaseUrl` keys are redacted; long strings capped; a request log line contains no body; an invalid `x-request-id` (with newline or too long) is replaced by a generated UUID.
- **SEC-06** (integration) CSV export: cells starting with `= + - @`, tab or CR are prefixed; quotes and newlines use RFC 4180; headers include `text/csv; charset=utf-8`, attachment filename built from month, `no-store`, `nosniff`.
- **SEC-07** (component + E2E) A brand, employee and conflict reason containing HTML render as text; no `dangerouslySetInnerHTML` in `src/` (static check).
- **SEC-08** (static) No `NEXT_PUBLIC_` variable other than `NEXT_PUBLIC_APP_URL`; no secret-like strings in `src/` or `.next/static`; `.env` files ignored by git; gitleaks over full history is clean.
- **SEC-09** (integration) `/api/health/live` returns only `{status:"ok"}` and does not touch the database; `/api/health` returns component statuses only (no versions, hosts, messages).
- **SEC-10** (integration) Handled by TC-49 and TC-29: no stack traces or SQL text in error bodies; generic 500 with request id; wrong content type rejected; no wildcard CORS.

---

## 9. Non-functional checks

- **TC-35 Accessibility:** axe-core on every main route in E2E, zero serious or critical violations; manual keyboard-only pass: generate → open cell → edit → conflict suggestion → publish; status readable without colour (simulate with CSS filter); 375 px has no page-level horizontal scroll. (WCAG 2.1 AA)
- **TC-36 Hardcoding scan:** `tests/static/no-hardcoding.test.ts` fails if `src/domain`, `src/services`, `src/app` contain seed employee/brand/process names, weekday names in scheduling logic, fixed holiday dates, literal staffing numbers outside schemas/limits, or a hardcoded week start. Allowlist for labels and enum names. (DOMAIN_RULES 2, T4)
- **Performance:** script seeds `seed-dataset`, generates and validates December 2026 five times, prints median and max; record the numbers in README (TASK-076). Alert if median > 5 s on the dev machine.
- **TASK-077 Sanity check:** deliberately break one rule (e.g. `available >= required` → `>`), confirm at least one test fails, restore. Record in the PR description.
- **TASK-083/084:** rehearse rollback (promote previous Vercel deployment) and a database restore once; write the steps and results in README.

---

## 10. Manual QA before deploy (TASK-080) and deployment smoke (TASK-082)

Preview URL, private window, seeded database:
1. Page loads in < 5 s with sample data, no login.
2. Generate, inspect a conflict, apply a suggestion, manual edit, change lab preview/save, publish/unpublish, export, history each work once.
3. Invalid inputs: `2026-13` in URL, 120% allocation, leave end before start, weekday 8, limit 500, 2 MB body → clean errors, no stack trace.
4. Two tabs edit the same roster → second gets the 409 reload dialog.
5. Keyboard-only pass; 375 px pass; 200% zoom pass.
6. Repeat step 2 once on the same deployment to confirm repeatability.

Deployment smoke on the public URL:
- **DS-01** URL loads over HTTPS with sample data, no login, demo banner visible.
- **DS-02** Generate December 2026 works and is fast; baseline matches.
- **DS-03** All five views load and agree.
- **DS-04** Conflict list with explanation and suggestion works; apply works.
- **DS-05** Change → gap → suggestion → apply works.
- **DS-06** Add a rule through the UI and regenerate includes it.
- **DS-07** `/api/health` and `/api/health/live` behave per SEC-09; demo reset without a token returns 403; `TEST_DATABASE_URL` is not set in production; `.env` is not served; security headers present (check with a header tool).

---

## 11. Traceability

| Area | Tests |
|---|---|
| W1, A1–A8, S1–S5, O10 | TC-22, TC-23, TC-31, TC-48, E2E-05 |
| W2, B1–B7 | TC-04–TC-09, TC-31 |
| W3, C2.4 | TC-06, TC-25, E2E-03 |
| W4, C1–C5, O1–O3 | TC-16, TC-17, TC-20, TC-21, TC-33, TC-37, TC-38, TC-43, E2E-01 |
| W5, E1–E6 | TC-32, E2E-01, E2E-06 |
| W6, D1–D8 | TC-01–TC-03, TC-10–TC-15, TC-27, TC-41 |
| W7, E7 | TC-18, TC-19, TC-38, TC-40, E2E-02 |
| W8, F1–F4 | TC-24, TC-25, TC-26, TC-44, E2E-03, E2E-04 |
| O4, O8 | TC-27, TC-28, E2E-03, E2E-07 |
| T1–T4, SUB1–SUB7 | TC-30, TC-34, TC-35, TC-36, TC-45–TC-49, SEC-01–SEC-10, TASK-077, DS-01–DS-07 |
| Q1–Q8 | Manual check against final implementation (TASK-090); not automated |

**TC-28** (CSV content) is covered in E2E-07 and SEC-06: exported rows match the on-screen coverage and formulas are neutralised.

---

## 12. Exit criteria

- Domain tests TC-01…TC-44 pass; no skipped tests.
- API integration tests TC-22…TC-49 pass against real Postgres in CI (including TC-49 request hardening).
- E2E-01…E2E-07 pass on preview.
- SEC-01…SEC-10 pass; no open High finding from `SECURITY.md`.
- TC-35, TC-36, TASK-077 complete.
- DS-01…DS-07 pass on production.
- README records the test count and generation timing.

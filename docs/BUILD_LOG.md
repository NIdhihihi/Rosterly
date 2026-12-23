# BUILD_LOG.md — Work log

> A short record of each work block: what changed, what was checked, and what is next.
> The work order lives in `docs/TASKS.md`. This file does not define rules.
> New entries go at the top, newest first.

---

## 2026-12-23 — TASK-073 hardcoding scan and domain review

**Done**
- Ran `tests/static/no-hardcoding.test.ts` (TC-36): all 4 tests passed (seed names, weekday names, holiday dates, staffing/week-start literals).
- Fresh-session review of `src/domain` against `docs/DOMAIN_RULES.md` sections 3–13 and the service callers of `validate`: requirements resolution, day-status rows, coverage and brand status, conflict catalogue/causes/dedupe/ordering, HC-05, weekly quota, conflict ids, suggestion candidate pool/ranking/deltas, impact verdicts, dates and week segmentation, message catalogue, determinism and purity. No clock, randomness or hardcoded business values found in domain code. Suggestion request descriptors omit `expectedRevision` by design; both UI callers add the current revision on submit.
- Fixed two deviations:
  - A cover on a non-operating process no longer counts in coverage `available` (A-08); `COVER_NOT_REQUIRED` is still raised and `required` stays 0. TC-15 edge test now also asserts `available: 0` and empty `availableEmployeeIds`.
  - Generator backup-cover candidates now apply the section 11 SC-04 tie-break (fewest changed entries) before employee code; regular working candidates (1 changed entry) beat backup-only candidates (2) when pod, brand and cover load tie. Added a TC-33 test.
- Generator step 8 repair loop cover removal was reviewed and left unchanged. A cover is attached to a flexible off only when no slack-feasible day exists in that week segment. The loop only moves an off inside the same segment, so the moved off cannot become feasible without a new cover. No reachable scenario can use the cover removal branch, so no untested code remains there.
- Updated `TASKS.md`, `AGENTS.md`, `TEST_PLAN.md` TC mapping.

**Checks**
- `npm run lint` passed with 0 errors.
- `npm run typecheck` passed.
- `npm run test:unit`: 33 files, 156 tests passed (includes static scan; 1 new test).
- Targeted domain tests (edge, generate, seed, no-hardcoding): 4 files, 27 tests passed.

**Not checked**
- Integration and E2E suites were not rerun; only pure domain code and tests changed, with no API, service, schema or UI changes.
- Full service-layer review beyond `validate` call sites is left for TASK-078 (document consistency check).

**Follow-up (same day):** Removed the repair-loop cover removal change after a scenario search found no reachable case for it; TC-15 and TC-33 fixes stay. Unit tests re-run after removal.

**Next unchecked task:** TASK-074 — security checklist in a fresh session.

## 2026-12-23 — TASK-072 accessibility pass and axe check

**Done**
- Added `@axe-core/playwright` and `tests/e2e/a11y.spec.ts` (TC-35): axe (WCAG 2.1 AA tags, zero serious/critical) on every main route and in the generate dialog, result dialog, day inspector, history drawer and change-lab preview; a keyboard-only flow (skip link, generate, open cell, edit, close with Esc, focus trap, publish, apply suggestion); status-without-colour check with grayscale filter; 375 px no page-level horizontal scroll check.
- Fixed from the axe run: roster cell accessible names now include the visible short code (as a separate word; axe strips parentheticals), coverage links include `showing have/need`, the four filter selects have accessible names, and the Changes page has an `h1`.
- Fixed the keyboard flow: dialog effect captures focus and restores it synchronously, does not steal focus on re-render, and manual edits refresh data silently so the grid does not unmount and lose focus.
- Kept native `<button>` cells (no `role="grid"` roving tabindex) per owner decision; `docs/DESIGN.md` section 9 updated. Updated cell name rule in DESIGN section 9 and unit test expectation.
- Updated `TASKS.md`, `AGENTS.md` and `TEST_PLAN.md` TC-35 mapping.

**Checks**
- `npm run typecheck` passed.
- `npm run build` passed.
- `npm run test:unit`: 33 files, 155 tests passed (re-run after labels; component tests re-run after Changes `h1` and overlay change).
- `npm run lint` passed with 0 errors (fixed a ref-write-during-render lint error in `overlay.tsx`).
- `npm run test:unit` passed: 33 files, 155 tests.
- `npx playwright test` on all specs (a11y, flows E2E-01…E2E-07, security, browser smoke, API persistence): 18 tests passed.
- Full integration suite was not re-run; no API, service, repository or schema code changed.

**Not checked**
- Screen-reader output and the visual grayscale check were not reviewed by a human. The owner should do those in the TASK-080 manual QA.

**Next unchecked task:** TASK-073 — hardcoding scan and fresh-session review.

## 2026-12-21 — TASK-071 end-to-end flows and live security checks

**Done**
- Added Playwright production-server setup: `playwright.config.ts` starts `next start` on `127.0.0.1:3000` with the guarded test database, one worker and a global setup that seeds `seed-dataset` and generates December 2026. DB helpers run through `tests/e2e/db-cli.ts` with `tsx` so Prisma and `@/` imports work outside Vite.
- Added `tests/e2e/flows.spec.ts` for E2E-01…E2E-07 and `tests/e2e/security.spec.ts` for live SEC-01 headers, SEC-02 built-bundle token scan and SEC-07 HTML-as-text rendering.
- Closed UI gaps found by the flows: process-day inspector drawer; invalid month URLs show the not-found page; readable conflicts/change-lab screens with names, filters, verdict cards, reasons, conflict delta and correct CSV link; coverage links carry status in their accessible names; employee view uses the same cell labels as the roster grid.
- Fixed the unavailability change type to match the API (`UNAVAILABILITY_ADD`) and added stable suggestion group labels for accessible Apply targeting.
- Updated `TASKS.md`, `AGENTS.md` and `TEST_PLAN.md`; next task is TASK-072.

**Checks**
- `npm run typecheck` passed.
- `npm run lint` passed with 0 errors.
- `npm run build` passed.
- `npm run test:unit` passed: 33 files, 155 tests (re-run after TASK-071 UI changes).
- `npx playwright test` per test on the production build: E2E-01…E2E-07, SEC-01, SEC-02, SEC-07 and the existing API/browser smoke tests all passed.

**Not checked**
- Full integration suite was not rerun (hosted test database is slow; no service/API logic changed except the change-lab request type already covered by E2E-04).
- TC-35 axe-core is deferred to TASK-072.

**Next unchecked task:** TASK-072 — Accessibility pass and axe check.

## 2026-12-21 — TASK-070 test completion and audit

**Done**
- Fixed the `TASKS.md` header and recorded the TASK-070 decisions (component TC IDs, static test folder, deferred live security checks, dedicated TC-43 test, local `.env.local` integration run).
- Added `tests/fixtures/edge.ts` and `tests/unit/domain/edge.test.ts` for TEST_PLAN section 5 edge cases; added the dedicated TC-43 baseline test in `seed.test.ts`.
- Added `tests/static/no-hardcoding.test.ts` (TC-36) and `tests/static/security.test.ts` (SEC-02, SEC-03, SEC-07, SEC-08); `npm run test:unit` now includes `tests/static`.
- Renamed all component and date-helper test titles from `TASK-0xx` to mapped TC/SEC IDs and added component coverage for locked inspector days, edit delta status, publish gate reasons, five-view parity, audit pagination, apply states, preview-before-save and HTML-as-text rendering.
- Added integration coverage for TC-45 API and database constraints, TC-47 strict unknown fields and overnight shift rejection, TC-20 invalid windows, TC-25 comp-off/unavailability recompute, TC-28 CSV content, SEC-03 guard and SEC-10 generic 500/CORS/content-type checks.
- Fixed roster screen edit merge so a PATCH response keeps unchanged entries visible; added publish rollup filtering/reason text, delta status announcement, history Load more and month input aria-label.
- Added TEST_PLAN section 13 audit mapping and documented deferred items and UI gaps.
- Updated `TASKS.md`, `AGENTS.md` and `TEST_PLAN.md`; next task is TASK-071.

**Checks**
- `npm run lint` passed.
- `npm run typecheck` passed.
- `npm run test:unit` passed: 33 files, 155 tests (including static scans).
- `npm run build` passed.
- Integration with `TEST_DATABASE_URL` loaded from `.env.local`: 6 files, 51 tests; 50 passed, 1 failed (TC-28 expected the backup-only employee as `WORKING`; CSV correctly returned `NON_OPERATING,INPUT_LOCKED`). Fixed the assertion and reran TC-28 alone: 1 passed, 13 skipped. The full integration suite was not rerun after that fix because the hosted test database takes about 19 minutes for a full pass.
- `npx vitest run tests/static` passed after the build: 9 tests (includes the optional `.next/static` SEC-02 scan).
- `npx vitest run tests/unit/lib/date.test.ts` passed: 7 tests after the title mapping.

**Not checked**
- TC-35 axe-core is deferred to TASK-072 (decision A).
- Live SEC-01 response headers and the full built-bundle SEC-02 grep are deferred to E2E/TASK-071.
- E2E-01…E2E-07 and browser rendering were not run in this block.

**Next unchecked task:** TASK-071 — End-to-end flows E2E-01 … E2E-07.

## 2026-12-20 — Runtime validation and endpoint smoke

**Done**
- Added Playwright startup, API persistence and browser smoke suites.
- Verified canonical read endpoints, unknown-route 404 behavior and seeded roster generation.
- Verified pod write/read/update/delete and automatic cleanup.
- Verified all five roster views and the Change Lab preview in Chromium.
- Found and fixed 375 px roster page overflow: the desktop toolbar now wraps on mobile.
- Updated the failed migration to use `DROP INDEX IF EXISTS`.
- Excluded generated modernization runtime files from full ESLint.
- Added `runtime-validation-report.md`.

**Checks**
- `npm run test:e2e` passed: 4 tests.
- `npm run lint` passed.
- `npm run test:unit` passed: 122 tests.
- `npm run test:integration` passed: 12 tests; 33 database suites skipped by the existing guard.
- `npm run build` passed.

**Restored**
- Reseed and migration state were prepared for the clean demo baseline.

## 2026-12-20 — Phase 6 live verification

**Verified**
- Applied pending Prisma migrations and corrected the failed migration to use `DROP INDEX IF EXISTS`.
- Restored the official seed dataset.
- Opened `/rosters/2026-12` in the browser and generated a FULL December 2026 roster successfully.
- Verified the Company, Pod, Brand, Process and Employee views rendered populated seed data.
- Verified the Brand and Bloom & Co coverage matrix showed `0/1` on the known 10 Dec gap.
- Verified the Process view showed assigned people and backup-only cells.
- Verified a manual working-day edit to weekly off persisted through the PATCH API and refreshed the grid.
- Verified `/rosters/2026-12/conflicts` loaded explanations, filters, 6 errors, 6 warnings, 12 info conflicts and backup/add-assignment suggestions.
- Verified `/rosters/2026-12/changes` loaded and produced a BREACHED NovaSkin leave impact preview.
- Verified the 375 px page document width matches the 375 px viewport without page-level horizontal overflow.

**Restored**
- Reseeded the local demo database after browser verification so no manual test edit remains.

**Next unchecked task:** TASK-070 — Complete Phase 7 test coverage.

## 2026-12-20 — TASK-061 through TASK-067 phase 6 completion

**Done**
- Completed Company, Pod, Brand, Process and Employee roster views using the shared roster read model.
- Added day-inspector editing for working/off states, cover add/remove actions and locked-day guidance.
- Added conflicts filters, explanations, causes, rollups and suggestion apply actions.
- Added Validate, Publish, Unpublish and audit History controls.
- Added the Change Lab preview/save flow for approved leave changes.
- Added roster and conflicts CSV entry points.
- Kept roster and employee grids horizontally scrollable and conflict/change layouts responsive.

**Checks**
- Focused Phase 6 conflict/change tests passed: 2 tests.
- `npm run test:unit` passed: 120 tests.
- `npm run typecheck` passed.
- `npm run test:integration` passed: 12 tests; 33 database suites skipped by the existing guard.
- `npm run build` passed.
- Changed Phase 6 files passed ESLint.

**Not checked**
- Browser rendering and live seeded-data mutation flows were not verified in this block.

**Next unchecked task:** TASK-070 — Complete Phase 7 test coverage.

## 2026-12-20 — TASK-060 roster grid

**Done**
- Added `src/components/roster/roster-screen.tsx`: company-wide monthly roster grid grouped by pod, sticky employee column, sticky day headers, day-status cells, cover badges, pod and backup-only tags, and the existing status legend.
- Added the Generate dialog with `FULL`, `PRESERVE_MANUAL`, and `REPAIR_WINDOW` modes, repair dates and optional employee selection.
- Added no-roster and loading/error states, existing-roster revision handling, result summary counts, refresh, and a conflicts link.
- Updated `/rosters/[month]` to render the roster screen.
- Added `tests/unit/components/roster-screen.test.tsx` with no-roster, generate-summary and populated-grid checks.

**Checks**
- `npx vitest run tests/unit/components/roster-screen.test.tsx` passed: 3 tests.
- `npm run typecheck` passed.
- ESLint passed for the changed implementation and test files.

**Not checked**
- Browser rendering and generation against a live seeded database were not checked in this block.
- Publishing remains owned by TASK-064; day-cell editing remains owned by TASK-062.

**Next unchecked task:** TASK-061 — Pod, brand, process and employee views.

## 2026-12-20 — TASK-055 availability screens

**Done**
- Added `src/components/config/availability-screen.tsx`: tabs for Leaves, Comp-offs, Unavailability. Leave form with employee/from/to/status/reason and Preview impact button. Status actions (approve/reject/cancel) with impact banner. Comp-off and unavailability forms. Only approved leaves show "Affects roster".
- Added route `/configure/availability`.
- Added component smoke test (2 tests).
- Docs: `TASKS.md` marks TASK-055 done; `AGENTS.md` start task updated to TASK-060.

**Checks**
- `npm run typecheck` passed.
- `npx eslint src tests` passed.
- `npx vitest run` (availability test) passed: 2 tests.
- `npm run build` passed; route present.

**Next unchecked task:** TASK-060 — Roster grid.

---

## 2026-12-20 — TASK-054 rules screens

**Done**
- Added `src/components/config/calendars-screen.tsx`: calendar profiles table with 7-day operating toggle, holiday behaviour selector, computed sentence; holidays table with add/delete.
- Added `src/components/config/overrides-screen.tsx`: overrides table (process, brand, scope, date/weekday, operates, min staff, reason) with filters and new/edit drawer.
- Added `src/components/config/settings-screen.tsx`: single form for all 9 settings keys with save and impact banner.
- Added routes `/configure/calendars`, `/configure/overrides`, `/configure/settings`.
- Added component smoke tests (5 tests).
- Docs: `TASKS.md` marks TASK-054 done; `AGENTS.md` start task updated to TASK-055.

**Checks**
- `npm run typecheck` passed.
- `npx eslint src tests` passed.
- `npx vitest run` (calendars, overrides, settings tests) passed: 5 tests.
- `npm run build` passed; routes present.

**Next unchecked task:** TASK-055 — Availability screens.

---

## 2026-12-20 — TASK-053 brands, processes, assignments screens

**Done**
- Added `src/components/config/brands-screen.tsx`: process types (small table + new/edit drawer), brands table (name, notes, status) with new/edit drawer, processes table (brand filter, name, brand, type, calendar, min staff, shift, status) with new/edit drawer. Process form: brand, process type, name, calendar profile, min staff, shift start/end, active.
- Added `src/components/config/assignments-screen.tsx`: assignments table (employee, pod, process, brand, allocation, backup-only) with brand and pod filters, new/edit drawer, remove confirm. Live hint when overlapping allocations exceed 100%.
- Updated `src/app/(app)/configure/brands/page.tsx` and `src/app/(app)/configure/assignments/page.tsx` to render the screens.
- Added `tests/unit/components/brands.test.tsx` (2 tests) and `tests/unit/components/assignments.test.tsx` (2 tests).
- Docs: `TASKS.md` marks TASK-053 done; `AGENTS.md` start task updated to TASK-054.

**Checks**
- `npm run typecheck` passed.
- `npx eslint src tests` passed.
- `npx vitest run` (brands + assignments tests) passed: 4 tests.
- `npm run build` passed; routes `/configure/brands` and `/configure/assignments` present.
- Viewed `/configure/brands` and `/configure/assignments` in the browser against the seeded test DB: both render with data; brand create/delete verified via API.

**Not done / not checked**
- Full CRUD in the browser UI (drawers save) was not exercised end to end.

**Next unchecked task:** TASK-054 — Rules screens.

---

## 2026-12-20 — TASK-052 team and pods screens

**Done**
- Added `src/components/config/team-screen.tsx`: a client screen for pods and employees. Pods table (name, lead, active) with new/edit drawer and delete. Employees table (code, name, pod, policy, days, quota, status, tags) with new/edit drawer. Employee form: full name, code, pod, active, policy radio (Fixed days / Flexible), weekday multi-selects, weekly quota (blank = default). Deactivation uses a confirm dialog explaining roster impact. Lead-in-use error shown in the form banner. Badges "Backup only" / "No assignment" derived from assignments.
- Updated `src/app/(app)/configure/team/page.tsx` to render `TeamScreen`.
- Added `tests/unit/components/team.test.tsx` (2 tests: empty states, new-pod drawer).
- Docs: `TASKS.md` marks TASK-052 done; `AGENTS.md` start task updated to TASK-053.

**Checks**
- `npm run typecheck` passed.
- `npx eslint src tests` passed.
- `npm run test:unit` (team test) passed: 2 tests.
- `npm run build` passed; route `/configure/team` present.
- Viewed `/configure/team` in the browser at dev: empty states render, "New pod" drawer opens with name/lead/active fields. Pod save could not be verified because the dev database is unseeded and has an incomplete schema (failed migration `20261217162824_add_comp_off_partial_unique`); no data was changed.

**Not done / not checked**
- CRUD against real data was not verified due to dev database state.
- Employee deactivation impact and lead-in-use error path were not exercised in the browser.

**Next unchecked task:** TASK-053 — Brands, processes, assignments screens.

---

## 2026-12-20 — TASK-051 app shell, demo banner, navigation, month selector, dashboard

**Done**
- Added `src/lib/date.ts` with `todayIn(timezone)` and UTC-noon helpers (`formatUtcDate`, `parseUtcDate`, `addDays`, `monthOf`, `firstDayOfMonth`, `lastDayOfMonth`, `daysInMonth`, `weekdayOf`, `formatDateLabel`). Unit tests in `tests/unit/lib/date.test.ts`.
- Added the app shell: route group `src/app/(app)/` with `layout.tsx` rendering `src/components/shell/app-shell.tsx`. The shell has the permanent demo banner, top bar (product name, month selector, help link), collapsible sidebar navigation, mobile bottom tab bar, skip link, 409 reload dialog and 429 banner. The 409/429 triggers use a window event bus (`rosterly:reload`, `rosterly:ratelimit`).
- Month selector lists existing roster months from `GET /api/v1/rosters` and a "Choose another month" picker (any `YYYY-MM` in range); selecting a month navigates to `/rosters/{month}`.
- Dashboard at `/` (`src/components/dashboard/dashboard.tsx`) shows severity cards, "Coverage on today" table, blocking conflicts and an empty state with a "Try this" card when no roster exists. Handles loading, error and 404 states.
- Added minimal placeholder pages for `/rosters/[month]`, `/rosters/[month]/conflicts`, `/rosters/[month]/changes` and `/configure/team` so navigation does not 404 before their tasks.
- Moved `src/app/page.tsx` into `src/app/(app)/page.tsx`. `/design` stays outside the shell and keeps its dev-only 404 gate (verified: 404 on a production server, 200 in dev).
- Component tests: `tests/unit/components/shell.test.tsx` (banner, nav, month selector load, 409 dialog, 429 banner) with a mocked `next/navigation`.
- Docs: `TASKS.md` marks TASK-051 done and moves the next task to TASK-052; `AGENTS.md` start task updated.

**Checks**
- `npm run typecheck` passed.
- `npx eslint src tests` passed.
- `npm run test:unit` passed: 21 files, 104 tests (8 new date tests, 5 new shell tests).
- `npm run build` passed; routes `/`, `/design`, `/rosters/[month]`, `/configure/team` present.
- Viewed `/` in the browser at dev: banner, top bar, month selector dropdown, empty-state dashboard and "Try this" card render; month selector opens and shows "No rosters yet" plus the month picker. `/design` renders the gallery.
- Production server: `/design` returns 404, `/` returns 200.

**Not done / not checked**
- Real hover/Tab pass on the new shell was not done.
- The dashboard's populated state (with seed data) was not viewed because the dev database has no roster; only the empty state was checked.
- Roster, conflicts, changes and configure pages are placeholders until TASK-060/TASK-063/TASK-065/TASK-052.

**Next unchecked task:** TASK-052 — Team and pods screens.

---

## 2026-12-20 — TASK-050 design tokens, base components and `/design`

**Done**
- Tokens: `src/app/globals.css` now holds the `DESIGN.md` section 6 palette in `:root` plus the seven day-status colour pairs, mapped to Tailwind v4 utilities with `@theme inline` (`bg-surface`, `text-muted`, `bg-day-leave-bg`, `rounded-card`, `rounded-control`). Focus ring, 1.4 line-height, system sans stack, a `.hatch` pattern for weekly offs and a reduced-motion guard. No new colour values were invented.
- Primitives in `src/components/ui`: button (primary, secondary, ghost, danger; icon; link), form field with hint and error wiring, error summary that takes focus, text/date/month/number/time/search inputs, select, textarea, checkbox, toggle, weekday multi-select, badges (7 day statuses, 4 coverage, 3 severities, 3 verdicts) with a lock/pencil origin mark, card and stat card, table with sticky head and sortable header, pagination, tabs, segmented control, filter chips, breadcrumb, modal, confirm dialog, drawer that becomes a bottom sheet under 768 px, toast, alert, banner, empty state, skeleton, spinner, tooltip that shows on keyboard focus, and the audit list.
- Roster parts in `src/components/roster`: `RosterCell` (accessible name carries employee, date, status and origin), `MiniCoverageCell`, `DayHeader`, `RowHeader`, `Legend`, `CoverageLegend`, `ConflictCard`, `CauseList`, `SuggestionCard`, `DeltaSummary`, `VerdictCard`.
- `/design` page: `src/app/design/page.tsx` returns 404 when `NODE_ENV` is `production` (owner decision, `DESIGN.md` section 3) and renders `src/components/design-gallery.tsx`, which shows every component in default, hover, focus, disabled, loading and error states. Sample text uses placeholders such as "Employee A", never seed names.
- Component tests: added `@testing-library/react`, `@testing-library/user-event` and `@testing-library/jest-dom` (Testing Library is pre-approved in `RULES.md` section 12; owner approved the install). New suites in `tests/unit/components` cover buttons, badges, form field and error summary, toggle and weekday select, modal/confirm/drawer focus handling, roster cells and the conflict card. They run under jsdom through a per-file directive and share `tests/setup/dom.ts`.
- Docs: `TASKS.md` marks TASK-050 done and moves the next task to TASK-051; `AGENTS.md` start task updated; `TEST_PLAN.md` naming rule covers component tests.

**Checks**
- `npm run typecheck` passed.
- `npx eslint src tests` passed.
- `npm run test:unit` passed: 19 files, 92 tests (29 new component tests).
- `npm run build` passed; `/design` is in the route list.
- Viewed `/design` in the browser at 1440 px and 375 px: tokens, badges, toggles, slide-over drawer and the error states render. At 375 px the page has no sideways scroll (document width 360 px). The toggle knob moves when checked.

**Not done / not checked**
- The production 404 gate was checked by reading the code; the built page was not opened on a production server.
- Hover and keyboard-focus visuals were not checked with a real pointer or Tab pass; the tooltip and focus ring were only read in code.
- The gallery is not linked from any navigation yet; TASK-051 adds the app shell.
- Nothing was committed or pushed in this block.

**Next unchecked task:** TASK-051 — app shell, demo banner, navigation, month selector, dashboard.

## 2026-12-20 — TASK-047 integration tests

**Done**
- Added `tests/setup/integration.ts`: guarded test-database bootstrap (`assertTestDatabase` from `tests/setup/db.ts`), forced `APP_ENV=test` for every integration run, env setup for the test URL, table clearing, seed helpers (`seedSeedDataset`, `seedMinimalConfig`), request/params/JSON helpers, `expectApiError`, `setDemoResetEnv`, `resetEnvForTests`; DB-backed suites use `describeDb` (`describe.skipIf(!dbTestsEnabled)`) so they skip cleanly without `TEST_DATABASE_URL`.
- Added `tests/integration/api-conventions.test.ts` (no DB): TC-29 error shape, request id, no-store, 404/405; TC-47 input validation; TC-49 hardening (content type, 100 KB limit, 500-change limit, no CORS, OPTIONS 405); SEC-01 security headers via `next.config`; SEC-09 live health.
- Added `tests/integration/config-api.test.ts` (DB): TC-22 CRUD, TC-47 config validation, TC-45 duplicates/FK restrict, TC-48 deactivation, TC-23 add data through the API.
- Added `tests/integration/roster-api.test.ts` (DB): TC-31 seed baseline via API, TC-19 publish gate/unpublish, TC-18 manual edit/locked 422/covers, TC-25 leave approve/reject/delete and multi-month with config change, TC-44 revert scope, TC-40 revision lock, TC-46 audit order/cursor/405, TC-27 suggestions and apply, SEC-06 CSV export.
- Added `tests/integration/impact-api.test.ts` (DB): TC-24 preview writes nothing and TC-26 verdicts (BREACHED, MAINTAINED, DEGRADED, already AT_MINIMUM, unaffected brand).
- Added `tests/integration/demo-reset.test.ts` (DB): TC-34 reset disabled/token/dataset/data replacement/audit/cooldown, SEC-04 reset limit, hashed keys, test-env bypass and 21st heavy call 429 with `Retry-After`, SEC-09 `/api/health`.
- CI: added a `prisma migrate deploy` step against `TEST_DATABASE_URL` before the integration tests.
- Docs: `TASKS.md` marks TASK-047 done and moves the next task to TASK-050; `AGENTS.md` start task updated.

**Fixes from the live test-DB run**
- `src/repositories/transaction.ts`: `pg_advisory_xact_lock` under Prisma 7 + `@prisma/adapter-pg` failed with "Failed to deserialize column of type 'void'". The query now casts to text (`SELECT pg_advisory_xact_lock(<key>)::text AS lock`).
- `vitest.config.mts`: `fileParallelism: false`, `testTimeout: 180_000`, `hookTimeout: 120_000` for the slow remote test database.
- `tests/setup/integration.ts`: one `TRUNCATE ... CASCADE` for reset, batched seed inserts, and a distinct `application_name` per test process so the env guard still sees a different connection string.
- `tests/integration/roster-api.test.ts`: item routes now used for leaf GET/PATCH/DELETE (was hitting the collection route and getting 405); TC-25 expects `INFEASIBLE_REQUIREMENT` when the minimum exceeds the active regular assignees.
- `tests/integration/demo-reset.test.ts`: SEC-04 heavy-limit test uses one real validate call plus fast invalid-month calls so it stays inside one fixed minute on the slow remote database.

**Checks**
- `npx prettier --write` on the new and changed files.
- `npm run typecheck` passed.
- `npx eslint src tests` passed.
- `npm run test:unit` passed: 14 files, 63 tests.
- `npm run test:integration` against the remote `app_test` database passed: 6 files, 45 tests, 0 skipped (about 18 minutes).
- `npm run build` passed.

**Not done / not checked**
- The suites need `TEST_DATABASE_URL` (database name ends in `_test`, migrations applied with `npx prisma migrate deploy`). Without it the DB-backed suites skip.
- This covers backend and API scope only. UI, E2E, SEC-07/08 and TC-35/TC-36 stay in later phases.

**Next unchecked task:** TASK-050 — Design tokens, base components and `/design` page.

## 2026-12-19 — TASK-042…TASK-046 availability, rosters, export, demo reset

**Done**
- TASK-042: added strict availability schemas (`src/types/availability.ts`) and `src/services/availabilityService.ts` for leaves, comp-offs and unavailability. Create/update return `{ item, impact }`; delete recomputes rosters and returns 204. Only APPROVED leave/comp-off changes touch rosters; unavailability always touches its date. Duplicate comp-off (non-cancelled) and unavailability return 409; unknown employee or bad leave dates return 400.
- TASK-043: added `src/types/roster.ts`, `src/services/rosterService.ts` and `src/services/impactService.ts`, plus thin routes under `src/app/api/v1/rosters/*` and `/api/v1/impact-preview`:
  - `GET /rosters` (envelope `{ items, nextCursor }`, month order), `POST /rosters/generate` (all modes, `expectedRevision` rules, no active employees → 400, audit, revision + 1), `GET /rosters/{month}` with `podId`/`brandId`/`processId`/`employeeId`/`date`/`severity` filters.
  - `PATCH /rosters/{month}/entries` (1–500 changes, all-or-nothing 422 `LOCKED_ENTRY`, delta of conflicts, DRAFT, revision + 1, audit), `POST .../covers` and `DELETE .../covers/{coverId}` (row 4 cover-only handling, `expectedRevision`).
  - `POST .../validate`, `POST .../publish` (422 `ROSTER_NOT_PUBLISHABLE` with non-rollup errors), `POST .../unpublish` (409 when not published), `GET .../conflicts/{conflictId}/suggestions`, `GET .../audit` (newest first, cursor).
  - `POST /impact-preview` supports all 17 change types from `DOMAIN_RULES.md` section 10 in memory, with no writes.
  - `handleApi` now supports heavy rate-limit bucket and skip options; generate, validate and impact preview use the `heavy` bucket.
- TASK-044: `GET /rosters/{month}/export?type=roster|conflicts&format=csv` with RFC 4180 quoting, formula neutralisation, control-character stripping and safe headers (`text/csv`, attachment filename from month, `no-store`, `nosniff`).
- TASK-045: `POST /api/admin/demo-reset` (disabled → 403, bearer token checked with hashed constant-time compare, reset rate limit and 60 s cooldown, advisory lock, one transaction, `DEMO_RESET` audit row with null roster) and `scripts/demo-reset.ts` (`npm run demo:reset`). Canonical seed data moved to `src/data/seedDataset.ts`; `seed/seed-dataset.ts` re-exports it (services cannot import `seed/` under the layer lint rules).
- TASK-046: `applyChange` now runs `REPAIR_WINDOW` over the affected dates of each touched roster and persists the result when `autoRepairOnInputChange` is true; impact is computed against the repaired state and the audit payload marks `autoRepaired`.
- Docs updated: `TASKS.md`, `ARCHITECTURE.md` (`GET /rosters` envelope, seed data location), `DOMAIN_RULES.md` (preview payload ids), `AGENTS.md`.

**Checks**
- `npx prettier --write` on the new and changed source files passed.
- `npm run typecheck` passed.
- `npx eslint src tests` passed. Full `npm run lint` was not re-run; it still fails only on the pre-existing `.github/modernize/.runtime/agent-hooks/guardModernizeDelegation.mjs`.
- `npm run test:unit` passed: 14 files, 63 tests.
- `npm run build` passed; all new routes are present under `/api/v1/rosters/*`, `/api/v1/impact-preview` and `/api/admin/demo-reset`.

**Not done / not checked**
- TASK-047 integration tests are not written and no endpoint was run against a seeded database (no `TEST_DATABASE_URL` or database mutation was used here).
- `GET /rosters/{month}` returns entry/cover ids from the stored rows; response shapes were checked by typecheck and build only, not by a live request.

**Next unchecked task:** TASK-047 — Integration tests for every endpoint.

## 2026-12-19 — TASK-041 configuration endpoints

**Done**
- Applied option A to the open decisions and the matching docs (`ARCHITECTURE.md`, `DOMAIN_RULES.md`, `TEST_PLAN.md`, `ASSUMPTIONS.md`): safe id pattern for seed ids and UUIDs; response envelopes `{ item }` / `{ item, impact }`; `impact: { month, impact }[]` (empty when no roster is touched); name-only edits touch no roster; no audit row when no roster is touched.
- Added strict Zod schemas for every configuration resource in `src/types/config.ts`, plus an `IdSchema` in `src/types/common.ts`.
- Rewrote `src/services/configService.ts` with `getCollection`, `getConfigItem`, `createConfigItem`, `updateConfigItem`, `deleteConfigItem`, `putSettings`; added `src/services/configLoader.ts` and `src/services/changeApplier.ts`.
- Implemented the shared ChangeApplier flow: recompute INPUT_LOCKED entries, row 4 cover-only status, validate/impact report (baseline vs hypothetical), employee deactivation cleanup and lead block, revert PUBLISHED rosters to DRAFT with revision + 1, write one audit entry per touched roster, and apply the touched-month rules.
- Added repository helpers for all-row reads and optional transaction clients (`RepoClient`), plus the missing `findAll*` helpers and `findRosterById`.
- Added thin `/api/v1/{resource}` and `/api/v1/{resource}/{id}` route handlers with the shared `handleApi` wrapper (request id, rate limit, error mapping, no-store) and 405 responses with `Allow`.

**Checks**
- `npm run typecheck` passed.
- `npx eslint src tests` passed. Full `npm run lint` and `npm run format:check` still fail only on `.github/modernize/.runtime/agent-hooks/guardModernizeDelegation.mjs`, which is outside the project changes.
- `npm run test:unit` passed: 14 files, 63 tests.
- `npm run build` passed.
- Dev server smoke on `127.0.0.1:3010`: invalid id → 400, `DELETE /api/v1/brands` → 405 with `Allow: GET, POST`, non-JSON content type → 400, unknown resource → 404, `limit=0` → 400, bad settings key → 400, empty local DB list and settings checks behaved as expected (`GET /api/v1/brands` → 200 `{ items: [], nextCursor: null }`; settings read on the unseeded local DB → 500 invalid stored settings).

**Not done / not checked**
- Mutations were not run against a seeded database; the local `.env.local` database is empty and the test database was not changed.
- Integration tests TC-22, TC-23, TC-25, TC-45 and TC-48 are written in TASK-047 against the test database.
- `autoRepairOnInputChange` repair after saved changes is TASK-046.

**Next unchecked task:** TASK-042 — Availability endpoints.

## 2026-12-18 — TASK-040 API conventions

**Done**
- Added shared strict Zod schemas in `src/types/common.ts` (month, date, UUID, weekday, allocation, min staff, quota, limit, cursor, string lengths, pagination query with sort allowlist) and re-exported from `src/types/index.ts`.
- Added cursor pagination helpers in `src/lib/pagination.ts` (`encodeCursor`, `decodeCursor`, `parseLimit`) with malformed-cursor → 400 `VALIDATION_ERROR`.
- Extended `src/lib/http.ts` with `requireJsonContentType`, `methodNotAllowedResponse` (405 with `Allow`) and `notFoundResponse` (404 standard shape).
- Added optional-catch-all `src/app/api/[[...path]]/route.ts` so unknown `/api/*` routes return the standard 404 shape.
- Added `src/proxy.ts` (Next.js 16 proxy convention) enforcing `application/json` content type on POST/PATCH/PUT mutations with a standard 400 response.

**Checks**
- `npm run typecheck`, `npm run lint`, `npm run test:unit` (14 files, 63 tests) and `npm run build` passed.
- Manual smoke: unknown API route → 404 standard shape; wrong content type → 400; health route still 200.

**Not done / not checked**
- 405 for a wrong method on a known route relies on each route exporting a handler using `methodNotAllowedResponse`; global enforcement is not possible in the App Router without per-route exports. Routes in TASK-041…TASK-043 will use the helper.
- Integration tests TC-29/TC-47/TC-49 are written in TASK-047.

**Next unchecked task:** TASK-041 — Configuration endpoints.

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

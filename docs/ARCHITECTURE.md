# ARCHITECTURE.md

> **Owns:** HOW the system is built — stack, layers, data model, API, configuration, logging, CI/CD, hosting.
> Scheduling semantics are defined in `DOMAIN_RULES.md`; this file must not redefine them.
> Decisions and alternatives are recorded in `DECISIONS.md` (ADR ids referenced below).

---

## 1. Stack (do not change without updating `DECISIONS.md`)

| Layer | Choice | ADR |
|---|---|---|
| Framework | Next.js (App Router) with TypeScript in strict mode; route handlers for the API | ADR-001, ADR-009, ADR-017 |
| Styling | Tailwind CSS driven by design tokens (`DESIGN.md`) | ADR-001 |
| Database | PostgreSQL (hosted; provider chosen via `DATABASE_URL`) | ADR-002 |
| ORM / migrations | Prisma, migration files only | ADR-002 |
| Validation | Zod schemas at every boundary, shared by API and UI forms | ADR-009 |
| Scheduling engine | Pure TypeScript, deterministic, in `src/domain` | ADR-003, ADR-006 |
| Unit / integration tests | Vitest (domain unit tests I/O-free; integration against a real Postgres) | ADR-015 |
| End-to-end tests | Playwright | ADR-015 |
| Lint / format | ESLint (strict), Prettier | — |
| Logging | Structured JSON logger with redaction | — |
| CI | GitHub Actions | ADR-016 |
| Hosting | Vercel (frontend + API) with a hosted Postgres | ADR-016 |

The libraries named in this table and their standard supporting tooling (for example the Prisma client, Tailwind plugins, Testing Library) are pre-approved. Any other dependency needs a stated reason and the owner's approval first (`RULES.md`).

---

## 2. System context

```
Operations manager / assessor (browser)
        │
        ▼
   Next.js app (UI + /api route handlers)
        │            │
        │            └── services ──► domain (pure engine)
        ▼                  │
  repositories ◄───────────┘
        │
        ▼
   PostgreSQL
```

No background workers, queues or caches in v1 (ADR-010). Generation is synchronous and bounded.

---

## 3. Layers and import rules (enforced by lint rules and review)

```
src/
  app/            Pages and API route handlers (thin: parse → service → respond)
  components/     Shared UI primitives (design system)
  features/       Feature UI, hooks and view models (employees, brands, rules,
                  availability, roster, conflicts, changes)
  services/       Application services: orchestrate repositories + domain
  domain/         Pure TypeScript: resolvers, coverage, validator, generator,
                  suggestions, impact analysis, message catalogue, types.
                  NO imports from app, features, services, repositories, Prisma, React, or Node I/O.
  repositories/   The ONLY layer that imports Prisma
  lib/            env/config validation, logger, error types, HTTP helpers, rate limiter, date utilities
  types/          Shared types and Zod schemas
  utils/          Small generic helpers
prisma/           schema, migrations, seed runner
seed/             Seed dataset files (data only). `seed/seed-dataset.ts` re-exports `src/data/seedDataset.ts`
                  so the demo reset service can load the same data without importing `seed/`
tests/            unit, integration, e2e, fixtures, static
docs/             Project documents
```

Rules:
1. UI never imports repositories or Prisma.
2. Route handlers contain no business logic.
3. The scheduler, validator and suggestions engine have no I/O, so they are unit-testable without a database.
4. Nothing outside `domain` decides scheduling outcomes.
5. Business values come from the database (`DOMAIN_RULES.md` section 2), deployment values from the environment (section 9 below).
6. Only `repositories/*` imports `@prisma/client`. `lib/rateLimiter.ts` may call a repository, not Prisma directly.

---

## 4. Data model

All tables carry string ids and `created_at`/`updated_at` timestamps (`TIMESTAMP(3)`, UTC, default now), except `setting` (key is the primary key), `holiday` (date is the primary key) and `rate_limit_bucket` (composite key). Implemented schema notes (2026-12-18): ids are `TEXT` (seed uses readable ids such as `brand-novaskin`; new rows use UUID strings); dates are ISO `YYYY-MM-DD` or `YYYY-MM` `TEXT`; shift times are `HH:MM` `TEXT`; `setting.value`, `audit_entry.payload` and the weekday arrays on `employee` are JSON stored as `TEXT` and parsed at the service layer. `calendar_profile_day` has its own `id` primary key (added in migration `20261218090000_phase2_constraints`). Some tables also carry text mirror columns (for example `process.brand` next to `process.brandId`) because the Prisma schema has no relation objects; services must write the same id to both columns and the foreign keys constrain the `*Id` columns. The migrations add 20 primary keys, 18 foreign keys, 21 CHECK constraints and the indexes listed below; the fixed-weekday non-empty rule for `FIXED_DAYS` employees is enforced by the service, not a database CHECK.

**No soft delete (A-10, ADR-012).** Retirement uses `is_active = false` on `pod`, `employee`, `brand`, `process_type` and `process`. Calendar profiles have no `is_active`; they can be hard-deleted only when unreferenced. Hard delete is allowed only when no row references the record; the database FK (`ON DELETE RESTRICT`) rejects it and the service returns 409 `CONFLICT` with a message to deactivate instead. The engine considers only active records.

| Table | Key fields | Constraints / notes |
|---|---|---|
| `setting` | `key` (text), `value` (text, JSON) | `key` primary key; the 9 keys in `DOMAIN_RULES.md` section 14; values validated against a per-key Zod schema on read/write |
| `pod` | `name`, `lead_employee_id` (nullable FK → employee, ON DELETE RESTRICT), `is_active` | `name` unique |
| `employee` | `full_name`, `employee_code`, `pod_id` (FK), `is_active`, `weekly_off_policy` (`FIXED_DAYS`/`FLEXIBLE`), `fixed_weekly_off_weekdays` (int[]), `weekly_offs_per_week` (int, nullable), `preferred_weekly_off_weekdays` (int[]) | `employee_code` unique; weekdays CHECK 1–7; CHECK fixed weekdays non-empty when policy is `FIXED_DAYS`; `weekly_offs_per_week` CHECK 0–7 |
| `process_type` | `name`, `is_active` | `name` unique |
| `brand` | `name`, `is_active`, `notes` (nullable text) | `name` unique |
| `calendar_profile` | `name`, `holiday_behaviour` (`OPERATES`/`CLOSED`) | `name` unique |
| `calendar_profile_day` | `calendar_profile_id`, `weekday` (1–7), `operates` (bool) | unique (`calendar_profile_id`, `weekday`), CHECK weekday 1–7; exactly 7 rows per profile enforced by the service inside a transaction |
| `process` | `brand_id`, `process_type_id`, `name`, `calendar_profile_id`, `min_staff_default` (int ≥ 0), `shift_start`, `shift_end` (nullable `TIME`), `is_active` | unique (`brand_id`, `name`); CHECK min_staff_default ≥ 0; CHECK both shift columns null or `shift_end > shift_start`; same-day shifts only (A-07) |
| `requirement_override` | `process_id`, `scope` (`DATE`/`WEEKDAY`), `date` (nullable), `weekday` (nullable 1–7), `operates` (nullable bool), `min_staff` (nullable int ≥ 0), `reason` (nullable text) | CHECK exactly one of `date`/`weekday` matches the scope; CHECK at least one of `operates`/`min_staff` is not null; unique (`process_id`, `scope`, `date`) and partial unique (`process_id`, `scope`, `weekday`) |
| `assignment` | `employee_id`, `process_id`, `allocation_percent` (int 1–100), `is_backup_only` (bool) | unique (`employee_id`, `process_id`); CHECK allocation 1–100 |
| `holiday` | `date`, `name` | `date` unique |
| `leave` | `employee_id`, `start_date`, `end_date`, `status` (`REQUESTED`/`APPROVED`/`REJECTED`/`CANCELLED`), `reason` (nullable) | CHECK `end_date >= start_date`; index (`employee_id`, `start_date`, `end_date`) |
| `comp_off` | `employee_id`, `date`, `status` (same enum), `reason` (nullable) | partial unique (`employee_id`, `date`) WHERE `status <> 'CANCELLED'` |
| `unavailability` | `employee_id`, `date`, `reason` (nullable) | unique (`employee_id`, `date`) |
| `roster` | `month` (`DATE`, first day of month), `status` (`DRAFT`/`PUBLISHED`), `revision` (int ≥ 1), `generated_at`, `published_at` (nullable) | `month` unique |
| `roster_entry` | `roster_id`, `employee_id`, `date`, `status` (day status enum), `origin` (`INPUT_LOCKED`/`GENERATED`/`MANUAL`) | unique (`roster_id`, `employee_id`, `date`) (HC-07) |
| `cover_assignment` | `roster_id`, `process_id`, `employee_id`, `date`, `allocation_percent` (int 1–100), `origin` (`GENERATED`/`MANUAL`) | unique (`roster_id`, `process_id`, `employee_id`, `date`) |
| `audit_entry` | `roster_id` (nullable FK → roster; null only for `DEMO_RESET` system rows), `kind` (text enum), `summary` (text), `payload` (text, JSON), `actor` (text, `"demo"` in v1) | append-only: no update/delete in repo or API; index (`roster_id`, `created_at`) |
| `rate_limit_bucket` | `key` (text), `window_start` (timestamptz), `count` (int) | primary key (`key`, `window_start`); old rows cleaned lazily |

Indexes: every foreign key; `roster_entry (roster_id, date)`; `roster_entry (employee_id, date)`; `leave (employee_id, start_date, end_date)`; `requirement_override (process_id, date)`; `cover_assignment (roster_id, date)`; `audit_entry (roster_id, created_at)`.

Derived, **never stored:** effective requirements, coverage matrix, conflicts, brand resource model, verdicts. No tenant column: the company is a single tenant (ADR-005); brands are the client dimension.

---

## 5. Domain engine (public surface)

Pure functions in `src/domain`, each taking plain data and returning plain data. All types live in `src/domain/types.ts`. Inputs are canonicalised by id before evaluation. See `DOMAIN_RULES.md` for behaviour; this list is the contract.

```ts
type DateStr = string;   // YYYY-MM-DD
type MonthStr = string;  // YYYY-MM

interface EngineConfig {
  settings: Settings;               // all 9 keys
  employees: Employee[];            // includes inactive; engine filters
  pods: Pod[];
  processTypes: ProcessType[];
  brands: Brand[];
  processes: Process[];
  calendarProfiles: CalendarProfile[];   // with days
  overrides: RequirementOverride[];
  assignments: Assignment[];
  holidays: Holiday[];
}

interface EngineInputs {
  leaves: Leave[];
  compOffs: CompOff[];
  unavailability: Unavailability[];
}

resolveRequirements(config: EngineConfig, dates: DateStr[]): EffectiveRequirement[]
// EffectiveRequirement = { processId, brandId, date, operates, requiredStaff }

resolveLockedEntries(config: EngineConfig, inputs: EngineInputs, dates: DateStr[]): LockedEntry[]
// LockedEntry = { employeeId, date, status, origin: "INPUT_LOCKED" }

computeCoverage(roster: RosterState, config: EngineConfig): CoverageMatrix
// CoverageMatrix = { cells: CoverageCell[], brandDays: BrandDay[] }
// CoverageCell = { processId, brandId, date, required, available, status, availableEmployeeIds }

validate(roster: RosterState, config: EngineConfig, scope?: ValidationScope): Conflict[]
// ValidationScope = { dates?: DateStr[], employeeIds?: string[], processIds?: string[] }
// Returns conflicts sorted canonically; suggestions are [] here.

generate(config: EngineConfig, inputs: EngineInputs, options: GenerateOptions): GenerationResult
// GenerateOptions = { month, mode: "FULL"|"PRESERVE_MANUAL"|"REPAIR_WINDOW",
//                     window?: { from: DateStr, to: DateStr, employeeIds?: string[] },
//                     existing?: RosterState }
// GenerationResult = { roster: RosterState, conflicts: Conflict[], coverage: CoverageMatrix,
//                      summary: { entries: number, covers: number, errors: number, warnings: number,
//                                 info: number, iterations: number, mode: string } }

suggest(conflict: Conflict, roster: RosterState, config: EngineConfig): Suggestion[]
describeConflict(conflict: Conflict): string
analyzeImpact(baseline: RosterState, hypothetical: RosterState, config: EngineConfig, month: MonthStr, baselineConfig?: EngineConfig, hypotheticalConfig?: EngineConfig): ImpactReport
```

`RosterState = { month, entries: RosterEntry[], covers: CoverAssignment[] }` (no ids required in memory; services map to database rows).

The validator is the single source of truth for conflicts (ADR-006). Generator, manual edits, impact preview, publish check and suggestions all call it.

---

## 6. Services

Services load data through repositories, call the domain, persist results in transactions, write audit entries, and return DTOs. Each service is a class or factory in `src/services` with constructor-injected repositories (for testability). Shared helpers in `src/repositories/transaction.ts`: `withTransaction` (interactive transaction, 60 s timeout) and `withAdvisoryLock` (takes `pg_advisory_xact_lock(421001)` inside the transaction). Generate, roster mutations and demo reset use the advisory lock. `auditEntryRepository` is append-only and exposes create/find only. Calendar profile days are read and replaced through `calendarProfileRepository`.

- `ConfigService` — CRUD for pods, employees, brands, process types, processes, calendar profiles, overrides, assignments, holidays, settings. Validates cross-entity rules (e.g. pod lead active, 7 calendar days, uniqueness). Input changes trigger the recompute flow (section 8).
- `AvailabilityService` — CRUD for leaves, comp-offs, unavailability. Changing a record triggers the recompute flow.
- `RosterService` — generate, get (roster + entries + covers + coverage + conflicts + audit summary), manual edits, cover add/remove, validate, publish, unpublish, list months, export CSV, audit list.
- `ImpactService` — builds a hypothetical state from a change descriptor and returns `analyzeImpact` without writes.
- `SuggestionService` — loads data for a conflict, calls `suggest` with the stored roster.
- `DemoResetService` — transactional reset to a seed dataset (`seed/`).
- `ChangeApplier` (used by ConfigService and AvailabilityService) — after saving an input/config change, recompute locked entries for touched months, manage employee deactivation cleanup (section 10 DOMAIN_RULES), validate, write audit, optional auto-repair, and return impact reports.

---

## 7. API

Style: REST, JSON, base path `/api/v1`. Zod validation on every input at the boundary. One context reader (no auth in v1). Thin handlers: parse → call service → map errors → respond.

### 7.1 Conventions

- Error shape: `{ "error": { "code", "message", "details?", "requestId" } }`.
- Error codes and status:

| HTTP | `code` | When |
|---|---|---|
| 400 | `VALIDATION_ERROR` | Zod failure, bad month/date/id/cursor, limit out of range, batch too large |
| 403 | `FORBIDDEN` | Demo reset disabled or bad/missing token |
| 404 | `NOT_FOUND` | Resource or roster month not found, or unknown `/api/*` route (map unknown API routes to this shape) |
| 405 | `METHOD_NOT_ALLOWED` | Wrong method on a known path |
| 409 | `CONFLICT` | Duplicate unique value, DB FK restrict, pod-lead deactivation block, stale `expectedRevision` (`details.currentRevision`) |
| 413 | `PAYLOAD_TOO_LARGE` | JSON body above 100 KB |
| 422 | `LOCKED_ENTRY` | Manual entry edit touches an `INPUT_LOCKED` or non-editable status |
| 422 | `ROSTER_NOT_PUBLISHABLE` | Publish with non-rollup ERRORs (`details.conflicts`) |
| 429 | `RATE_LIMITED` | Rate limit hit; `Retry-After` header set |
| 500 | `INTERNAL` | Unexpected error; generic message; details only in logs |

- `x-request-id` on every response (validated client value or generated UUID).
- `Cache-Control: no-store` on all API responses.
- List endpoints: cursor pagination `?limit=&cursor=`. Default limit 50, max 100; cursor is opaque base64 of `{sortValue, id}`; malformed cursor → 400. Deterministic order (`sort` allowlist per resource, default `id` ascending; or documented natural order).
- Resource ids use a safe id pattern: `^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$` (readable seed ids such as `brand-novaskin` and UUIDs both pass; spaces and path separators fail with 400).
- Response envelopes: list returns `{ items, nextCursor }` (cursor pagination, default order by `id` ascending); single item returns `{ item }`; create returns 201 `{ item, impact? }`; update returns `{ item, impact? }`; delete returns 204 with no body. `impact` is always present on resources that can touch rosters and is `[]` when no roster is touched. Pods and process types return `{ item }` only.
- JSON body limit 100 KB; maximum 500 changes per `PATCH /entries`.
- Only `application/json` accepted for JSON mutations (415 `UNSUPPORTED_MEDIA_TYPE` otherwise — add to the error table if implemented; simple choice: 400 `VALIDATION_ERROR`).
- No CORS headers (same-origin only).

### 7.2 Configuration resources (CRUD)

`pods`, `employees`, `brands`, `process-types`, `processes`, `calendars` (create/update includes the 7 day rows; `PATCH` replaces the day set), `requirement-overrides`, `assignments`, `holidays`, `leaves`, `comp-offs`, `unavailability`, `settings` (`GET` returns all, `PUT` accepts a partial object of keys and validates all).

For each: `GET /` (list `{ items, nextCursor }`), `POST /` (create → 201), `GET /{id}` (`{ item }`), `PATCH /{id}`, `DELETE /{id}` (204; only if unreferenced, else 409). Special cases:
- `DELETE /employees/{id}` only when unreferenced; otherwise use `PATCH { isActive: false }`.
- `PATCH /employees/{id}` with `isActive: false` runs the deactivation flow and returns `{ item: employee, impact }`.
- Create and update return `{ item, impact }` for employees, brands, processes, calendars, requirement overrides, assignments, holidays and settings (`PUT /settings` returns `{ item: settings, impact }`). `impact` is always present on these resources and is `[]` when no existing roster is touched.
- `impact` shape: `{ month, impact }[]`, one entry per touched roster month, sorted by month; each `impact` is the report in `DOMAIN_RULES.md` section 10.
- Pods and process types return `{ item }` only (they do not touch rosters).
- Touched-month rules: name-only edits (pod, brand, process type, process, calendar or employee name/code/notes) touch no roster. Scheduling fields (employee policy/preferences/quota, brand/process active flag, process brand/calendar/min staff/shift, calendar days or holiday behaviour, override fields, assignment fields, holiday date, scheduling settings except `timezone` and `suggestionsPerConflict`, and employee deactivation) touch the affected months: all existing rosters, or only the month of a date for a DATE override or holiday change.
- Audit: a saved change writes one audit entry per touched roster; a change that touches no roster writes no audit row (only `DEMO_RESET` uses a null `roster_id`).
- `GET /brands/{id}/processes` optional filter shortcut; otherwise use `GET /processes?brandId=`.

### 7.3 Roster operations

`{month}` is `YYYY-MM` (Zod `^\d{4}-(0[1-9]|1[0-2])$`, range 2020-01 … 2035-12).

| Method and path | Purpose |
|---|---|
| `GET /rosters` | List existing roster months: `{ items: [{ month, status, revision, generatedAt, publishedAt }], nextCursor }` (default order by month) |
| `POST /rosters/generate` | Body: `{ month, mode, window?: { from, to, employeeIds? }, expectedRevision?: number }`. `expectedRevision` is required when a roster already exists for the month and must be omitted otherwise. Returns `{ roster, entries, covers, coverage, conflicts, summary }`. Creates the roster (`DRAFT`, revision 1) or replaces its contents (revision + 1). |
| `GET /rosters/{month}` | Full read model: `{ roster, entries, covers, coverage, conflicts }`. Filters: `podId`, `brandId`, `processId`, `employeeId`, `date`, `severity`; filters narrow the returned data, not validation. Returns 404 if no roster exists for the month. |
| `PATCH /rosters/{month}/entries` | Body: `{ expectedRevision, changes: [{ employeeId, date, status: "WORKING"\|"WEEKLY_OFF" }] }` (1–500 changes). Returns `{ revision, entries, delta, conflicts }`. All-or-nothing on `LOCKED_ENTRY`. |
| `POST /rosters/{month}/covers` | Body: `{ expectedRevision, processId, employeeId, date, allocationPercent? }`. Returns `{ revision, cover, entries, delta, conflicts }`. |
| `DELETE /rosters/{month}/covers/{coverId}?expectedRevision=n` | Removes the cover. Returns `{ revision, entries, delta, conflicts }`. |
| `POST /rosters/{month}/validate` | Body: `{}`. Runs full validation, persists nothing, returns `{ conflicts, coverage }`. |
| `POST /rosters/{month}/publish` | Body: `{ expectedRevision }`. 422 if any non-rollup ERROR. Returns `{ roster }`. |
| `POST /rosters/{month}/unpublish` | Body: `{ expectedRevision }`. Only from `PUBLISHED`. Returns `{ roster }`. |
| `GET /rosters/{month}/conflicts/{conflictId}/suggestions` | Recomputed suggestions for one conflict: `{ conflict, suggestions }`. `conflictId` is the canonical conflict id; URL-encoded. |
| `GET /rosters/{month}/export?type=roster\|conflicts&format=csv` | CSV download (section 7.5). |
| `GET /rosters/{month}/audit?limit=&cursor=` | Audit entries, newest first: `{ items: AuditEntry[], nextCursor }`. |
| `POST /impact-preview` | Body: `{ month, change: { type, payload } }` (`DOMAIN_RULES.md` section 10). Dry-run, nothing saved. Returns `{ month, impact }`. |

Roster mutations (`generate` on existing roster, `entries`, `covers`, `publish`, `unpublish`) require a matching `expectedRevision`; a mismatch returns 409 `CONFLICT` with `details.currentRevision` and saves nothing (ADR-017). Configuration edits and availability records are last-write-wins.

### 7.4 Operations

- `GET /api/health/live` → 200 `{ status: "ok" }`, no database access.
- `GET /api/health` → 200 or 503 `{ status: "ok"|"degraded", components: { database: "ok"|"error" } }`.
- `POST /api/admin/demo-reset` → header `Authorization: Bearer <DEMO_RESET_TOKEN>`; body `{ dataset?: string }` (default `SEED_DATASET`). 403 if disabled or token wrong. Rate limited (5 attempts / 15 min / IP; 60 s global cooldown). Runs in one transaction; writes audit; returns `{ reset: true, dataset, counts }`. Details in `SECURITY.md`.

### 7.5 CSV export

- `type=roster`: one row per employee per date with columns `employee_code, employee_name, pod, date, day_status, origin` (stable order: date, employee_code).
- `type=conflicts`: columns `severity, code, is_rollup, date, brand, process, employee, causes, explanation`.
- RFC 4180 quoting; formula neutralisation for cells starting with `= + - @`, tab or CR (prefix with `'`); strip control characters except newline and tab.
- Headers: `Content-Type: text/csv; charset=utf-8`, `Content-Disposition: attachment; filename="roster-2026-12.csv"` (filename from validated month only), `Cache-Control: no-store`, `X-Content-Type-Options: nosniff`.

### 7.6 Rate limits (ADR-014)

DB-backed fixed-window counters keyed by `sha256(ip + ":" + bucket)` in `rate_limit_bucket`. Limits:

| Bucket | Endpoints | Limit |
|---|---|---|
| `heavy` | `POST /rosters/generate`, `POST /impact-preview`, `POST /rosters/{month}/validate` | 20 / minute |
| `mutate` | all other non-GET `/api/v1/*` | 120 / minute |
| `read` | GET `/api/v1/*` | 300 / minute |
| `reset` | `/api/admin/demo-reset` | 5 / 15 minutes, plus 60 s global cooldown |

IP = first entry of `x-forwarded-for` (Vercel sets it) or `"unknown"`. Over limit → 429 `RATE_LIMITED` with `Retry-After`. If `APP_ENV=test` the limiter is disabled. If the limiter storage fails, log an error and allow the request (fail-open) but note it.

---

## 8. Key flows

**Generate:** request → validate input and `expectedRevision` → load config and inputs → `generate` → in one transaction persist roster/entries/covers and audit → return roster + conflicts + coverage.

**Manual edit:** request → validate and check revision in transaction → load roster + config → apply changes in memory (reject locked) → scoped `validate` for affected employees/processes/dates → compute delta → persist entries/covers, set `DRAFT` if needed, revision + 1, audit → return delta.

**Input change (leave/comp-off/unavailability saved):** validate → persist input in a transaction → recompute INPUT_LOCKED entries for every touched existing roster month (create missing entries where needed? No: only update existing roster months; if the month has no roster, nothing to recompute) → run employee-deactivation cleanup if applicable → full validation per touched roster → build impact report (before = stored state with old inputs; after = new state) → revert touched `PUBLISHED` rosters to `DRAFT` with revision + 1 → audit entry per touched roster → optional `REPAIR_WINDOW` if `autoRepairOnInputChange` → return item + impact.

**Configuration change:** same as above for configuration edits (assignments, processes, calendars, overrides, holidays, settings, employee policy, deactivation).

**Impact preview:** request → load config, inputs and the baseline roster → build hypothetical state in memory (including hypothetical config for config changes) → baseline validation result is recomputed for the touched month → `analyzeImpact` → return report; nothing persisted, no audit.

**Publish:** full validate → if any non-rollup ERROR, 422 with conflicts → else `PUBLISHED`, revision + 1, audit.

**Recompute rule for locked entries:** for each touched roster month, for each active employee and date, recompute rows 1–3 and 5–6 of DOMAIN_RULES section 4 and update `roster_entry` rows whose origin is `INPUT_LOCKED`; if a day changes from `INPUT_LOCKED` to an editable status (for example a cancelled leave on a previous working day) it becomes `WORKING` (GENERATED) unless it is in a week where a flexible quota needs repair. Dates that were not locked before and are locked now replace any GENERATED/MANUAL status with the locked status. Row 4 (backup-only cover) is reapplied after cover changes.

---

## 9. Configuration (environment variables only)

| Variable | Purpose | Notes |
|---|---|---|
| `APP_ENV` | `local`, `preview`, `production`, or `test` | Selects behaviour such as debug logging permission and rate-limit/limiter off in tests |
| `NEXT_PUBLIC_APP_URL` | Public base URL | The only variable exposed to the browser |
| `DATABASE_URL` | Runtime database connection (pooled) | Different per environment |
| `DIRECT_DATABASE_URL` | Direct connection for migrations | Different per environment |
| `TEST_DATABASE_URL` | Database for integration and e2e tests | Required only when `APP_ENV=test`; must end in `_test`; never production |
| `LOG_LEVEL` | `debug`, `info`, `warn`, `error` | `debug` rejected when `APP_ENV=production` |
| `SEED_DATASET` | Name of the dataset in `seed/` to load | Selects data, contains no secrets; default `seed-dataset` |
| `DEMO_RESET_ENABLED` | `true`/`false` | Gates `POST /api/admin/demo-reset` |
| `DEMO_RESET_TOKEN` | Secret token for demo reset | Required when reset is enabled; at least 32 characters |

Startup validation with Zod in `src/lib/env.ts`:
- Reject missing or malformed variables with a clear message that names the variable (never prints values).
- `LOG_LEVEL=debug` with `APP_ENV=production` → error.
- `APP_ENV=production` with `DEMO_RESET_ENABLED=true` → allowed but logged as a warning at startup.
- `DEMO_RESET_ENABLED=true` requires `DEMO_RESET_TOKEN` of length ≥ 32 (use a random 48-character hex string). Otherwise startup fails.
- `TEST_DATABASE_URL`, when set, must not equal `DATABASE_URL` and its database name must end with `_test`. Otherwise startup fails.
- The test bootstrap (`tests/setup/db.ts`) repeats the `_test` guard before any reset or migration. `prisma migrate reset` is never run against a database whose name does not end in `_test`.

`.env.example` lists every variable with a comment and **no real values**. Real values live in untracked local files and in the hosting platform settings. Separate values per environment; preview never shares a database with production.

No other `NEXT_PUBLIC_` variable may be added (a review check).

---

## 10. Logging, errors and HTTP security

- Structured JSON logs; levels debug/info/warn/error. One log line per request and per handled error.
- Request id: accept `x-request-id` only if it matches `^[A-Za-z0-9-]{8,64}$`, else generate a UUID; return it in the response header.
- Log fields: `time`, `level`, `msg`, `requestId`, `method`, `path`, `status`, `durationMs`, `code` (error code), and entity ids where useful. **Never** request bodies, query string values, response bodies, tokens or database URLs.
- Redaction: helper `redact(obj)` removes keys matching `password|token|secret|authorization|cookie|database_url` (case-insensitive) and caps strings at 200 chars. Applied to every logged object.
- Errors: a domain/app error class carries `code`, `httpStatus`, safe `message`, optional `details`. Unexpected errors are logged with stack; clients get `INTERNAL` + request id.
- HTTP headers set in `next.config.ts` for all routes (ADR-014):
  - `Strict-Transport-Security: max-age=63072000; includeSubDomains; preload`
  - `X-Content-Type-Options: nosniff`
  - `X-Frame-Options: DENY`
  - `Content-Security-Policy` with `frame-ancestors 'none'`, `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`, `default-src 'self'`, `img-src 'self' data:`, `connect-src 'self'`, `script-src` and `style-src` as required by Next.js. Start with the policy in report-only mode if needed; enforcing is the target before submission (SECURITY.md).
  - `Referrer-Policy: strict-origin-when-cross-origin`
  - `Permissions-Policy: camera=(), microphone=(), geolocation=()`
  - `X-Powered-By` disabled (`poweredByHeader: false`).
- Performance budget: heavy endpoints must respond in a few seconds for the seed dataset; generation has a service-level timeout guard (config constant 20 s, returns 500 `INTERNAL` with a hint; never partial writes because persistence is one transaction after generation completes).

---

## 11. Delivery pipeline

- **Git:** `main` is always deployable; one feature per branch; pull requests only; Conventional Commits (`RULES.md`). Commit messages must not contain secrets.
- **CI (GitHub Actions) on every PR and push to main:**
  1. `npm ci`
  2. `npm run lint`
  3. `npm run typecheck`
  4. `npm run test:unit`
  5. `npm run test:integration` against a Postgres service container (`TEST_DATABASE_URL=postgresql://postgres:postgres@localhost:5432/app_test`, `APP_ENV=test`)
  6. `npm run build`
  7. `npm audit --omit=dev --audit-level=high`
  8. secret scan with gitleaks (pinned version, full history).
  Workflow `permissions: contents: read`. E2E tests run as a separate job (Playwright against a production build with the test database).
- **CD (ADR-016):** every PR gets a Vercel preview deployment using the preview database; merging to `main` deploys production. Database migrations run with `prisma migrate deploy` before the new version serves traffic; a failed migration fails the deploy. Never use `prisma db push` in preview or production.
- **Rollback:** promote the previous deployment in Vercel. Migrations are written backward-compatible with the previous release (add nullable columns first; drop later) and the procedure is documented in README ("Deployment and rollback", TASK-083).
- **No secrets in workflows:** the CI uses only the Postgres service container password for tests. Vercel pulls production env from the hosting platform.

---

## 12. Hosting

| Component | Provider type | Notes |
|---|---|---|
| App + API | Vercel | Preview per PR, production from `main` |
| Database | Hosted PostgreSQL (Neon, Supabase, Vercel Postgres or similar, chosen via `DATABASE_URL`) | Separate database for preview/test and production; automated backups enabled on production; pooled runtime URL and direct migration URL |
| Files / queues / cache | None in v1 | ADR-010 |

Billing alerts are enabled on each provider. If a hosting decision changes, update this table and `DECISIONS.md` together.

---

## 13. Scaling notes (supports README Q7)

At roughly double the team and brand count the design still holds because the engine works on one month of a few hundred employees and generation is bounded by `maxRepairIterations`. First changes would be: run generation as a background job with progress; persist the coverage matrix as a materialised view; add authentication, roles and the approval workflow; add per-pod permissions; cache config reads with organisation scoping if multiple companies are ever served; replace the heuristic with a constraint solver if the problem becomes multi-shift.

---

## 14. Testing hooks

- Domain tests import from `src/domain` directly; no database.
- Integration tests call service functions and route handlers with `APP_ENV=test` and the guarded `TEST_DATABASE_URL`.
- Time-dependent behaviour: the only clock read is `todayIn(timezone)` in `lib/date.ts`, injected into UI pages; domain never reads the clock.
- Seed reset for e2e uses the guarded test path, not the production reset endpoint.

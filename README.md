# Smart Roster Management System

A browser tool for an operations manager who plans monthly rosters for a team of 30+ employees across several brands, processes and pods. Each brand has its own working rules. The tool generates a monthly roster, checks every coverage rule, explains each conflict with a suggested fix, and handles changes without a manual rebuild.

Built for the DataStraw internship assignment. All names, brands and holidays in the sample data are fictional.

- **Live app:** https://rosterly-68sk.vercel.app (skeleton deployment; final app checked at TASK-082)
- **Demo video:** <!-- FILL BEFORE SUBMIT: link --> _to be added after recording (TASK-092)_

---

## What it does

- **Team and rules** — employees, pods with pod leads, brands, process types, processes, assignments with allocation %, backup-only flags, weekly-off policies and preferences, calendar profiles, requirement overrides for a date or weekday, holidays, leaves, comp-offs, unavailability, settings. Everything is editable in the UI; no code change is needed.
- **Monthly generation** — pick a month and mode (`FULL`, `PRESERVE_MANUAL`, `REPAIR_WINDOW`). The generator is deterministic: the same data gives the same roster.
- **Conflict detection** — one shared rule engine checks ten conflict codes. Hard errors block publishing; warnings and info never do. Every conflict has a plain explanation, its causes and ranked, dry-run-validated suggestions.
- **Five views, one read model** — company, pod, brand, process and employee views all read the same coverage matrix, so they never disagree.
- **Manual edits** — toggle a day between working and weekly off, or add and remove a cover. The server re-checks only the affected part and returns the change in conflicts.
- **Handling changes** — preview the impact of a leave, unavailability, assignment change, new rule, new holiday or an employee deactivation. See a verdict per brand (`MAINTAINED`, `DEGRADED`, `BREACHED`), then save. A published roster goes back to draft and the locked days are recomputed.
- **Publish gate and CSV export** — publishing is blocked while any blocking error exists. Roster and conflicts export as CSV.
- **Audit history** — every roster change and saved change is recorded per month.

The UI has no login. It is a shared demo workspace with fictional data. Anyone with the link can edit. See [Security](#security-and-data) below.

---

## Quick start (local)

Requirements: Node.js 20 or newer, npm, a PostgreSQL 15+ database (local or hosted), Git.

```bash
git clone https://github.com/NIdhihihi/Rosterly.git
cd Rosterly
npm ci

cp .env.example .env.local
# Edit .env.local: set DATABASE_URL, DIRECT_DATABASE_URL, NEXT_PUBLIC_APP_URL

npx prisma generate
npm run db:migrate      # prisma migrate deploy
npm run db:seed         # loads SEED_DATASET (default: seed-dataset)

npm run dev             # http://localhost:3000
```

Open `http://localhost:3000`. No roster exists for the first month: click **Generate roster** (month December 2026 in the seed) and explore.

### Scripts

| Script | What it does |
|---|---|
| `npm run dev` | Local dev server |
| `npm run build` | Production build |
| `npm run start` | Start the production build |
| `npm run lint` | ESLint, including layer import rules |
| `npm run typecheck` | TypeScript check, no emit |
| `npm run test:unit` | Domain unit tests (no database) |
| `npm run test:integration` | Service and API tests against `TEST_DATABASE_URL` (name must end in `_test`) |
| `npm run test:e2e` | Playwright end-to-end flows |
| `npm run db:migrate` | `prisma migrate deploy` |
| `npm run db:seed` | Replace all tables with the seed dataset in one transaction (operator use; run migrations first) |
| `npm run demo:reset` | Operator-only reset to seed via `POST /api/admin/demo-reset` with the bearer token from your env file (not exposed in the UI) |

### Environment variables

Every variable is listed in `.env.example`. The app checks them at startup and stops with a clear message if one is missing or malformed.

| Variable | Purpose |
|---|---|
| `APP_ENV` | `local`, `preview`, `production` or `test` |
| `NEXT_PUBLIC_APP_URL` | Public base URL (the only browser-visible variable) |
| `DATABASE_URL` | Pooled runtime database connection |
| `DIRECT_DATABASE_URL` | Direct connection for migrations |
| `TEST_DATABASE_URL` | Test database; required for tests; name must end in `_test` and must differ from `DATABASE_URL` |
| `LOG_LEVEL` | `debug`, `info`, `warn`, `error` (`debug` is rejected in production) |
| `SEED_DATASET` | Dataset name under `seed/` (default `seed-dataset`) |
| `DEMO_RESET_ENABLED` | `true`/`false`; gates the operator reset endpoint |
| `DEMO_RESET_TOKEN` | Required when reset is enabled; at least 32 characters |

---

## How it works

### Rules model that drives everything

- A **Process** is a ProcessType (e.g. Customer Support) operated for one Brand. It owns a **calendar profile** (which weekdays operate + holiday behaviour), a default minimum staff and an optional shift window.
- A **Brand operating calendar** (what each process needs on a date) is kept separate from an **Employee working schedule** (each employee's day status).
- Every rule is **data**, not code. The engine only holds mechanisms.

### Generation in one paragraph

1. Resolve the effective requirement of every process for every date (date override → weekday override → holiday → profile day).
2. Lock the days that come from approved inputs and calendars (leave, comp-off, unavailability, public holiday, non-operating).
3. Place fixed weekly offs.
4. Place flexible weekly offs, most-constrained employee first, only on days that keep coverage (or where a backup cover can keep coverage), preferring the employee's preferred weekday and then the lightest off-load.
5. Fill the rest as working.
6. Validate the whole roster with the one shared validator.
7. Run a bounded repair loop for weekly-rest quota problems.

Full rules: [`docs/DOMAIN_RULES.md`](docs/DOMAIN_RULES.md).

### Architecture

- Next.js (App Router) + TypeScript + Tailwind; route handlers under `/api/v1`.
- PostgreSQL + Prisma (migrations, constraints, transactions).
- Pure deterministic domain engine in `src/domain` (no I/O, no clock, no model calls).
- Services for flows, repositories for the database, thin API handlers, Zod at every boundary.
- Security headers in `next.config.ts`; DB-backed rate limits on expensive and reset endpoints.

Details: [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md). UI: [`docs/DESIGN.md`](docs/DESIGN.md). Security: [`docs/SECURITY.md`](docs/SECURITY.md).

### Documents

| File | Content |
|---|---|
| [`docs/PRD.md`](docs/PRD.md) | Requirements, scope, traceability to the assignment PDF |
| [`docs/DOMAIN_RULES.md`](docs/DOMAIN_RULES.md) | Scheduling rules (single source of truth) |
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) | Stack, data model, API, env, CI/CD |
| [`docs/DESIGN.md`](docs/DESIGN.md) | Screens, components, accessibility |
| [`docs/TEST_PLAN.md`](docs/TEST_PLAN.md) | Test IDs and verification |
| [`docs/SECURITY.md`](docs/SECURITY.md) | Controls, accepted risks, checklist |
| [`docs/SEED_DATA_SPEC.md`](docs/SEED_DATA_SPEC.md) | Sample dataset and expected baseline |
| [`docs/ASSUMPTIONS.md`](docs/ASSUMPTIONS.md) | Answers to gaps in the problem statement |
| [`docs/DECISIONS.md`](docs/DECISIONS.md) | Decision log (ADR) |
| [`docs/TASKS.md`](docs/TASKS.md) | Build plan |
| [`docs/BUILD_LOG.md`](docs/BUILD_LOG.md) | Work log: what changed, checks run, next task |
| [`RULES.md`](RULES.md) | Working rules and definition of done |
| [`AGENTS.md`](AGENTS.md) | Entry point for AI coding agents |

---

## Demo walkthrough (sample data)

Seed: 34 employees, 15 brands (12 single-resource = 80%, 3 multi-employee), 5 pods, 4 process types, 3 calendar patterns, 3 holidays, 4 requirement overrides, leaves, comp-offs and unavailability in December 2026. Details: [`docs/SEED_DATA_SPEC.md`](docs/SEED_DATA_SPEC.md).

1. **Dashboard** shows December 2026 with no roster yet. Click **Generate** → `FULL`.
2. Result: **5 blocking errors** and **12 info** (single-resource brand risks):
   - Bloom & Co Customer Support, 10 Dec: no coverage (Nisha Kulkarni on approved leave) → suggestion: cover by Priya Sen (same pod, backup-only).
   - Bloom & Co Abandoned Cart, 10 Dec: no coverage → suggestion: cover by Nikhil Jain.
   - NovaSkin Customer Support, 15 Dec: 1 of 2 available (Aarav Sharma on leave) → suggestion: cover by Sneha Reddy.
   - Kaya Care NDR, 18 Dec: no coverage (Sana Khan unavailable) → suggestion: cover by Sameer Ali.
   - GlowMint Customer Support, 31 Dec: needs 2 staff, only 1 assigned → infeasible; add an assignment or escalate.
3. Open conflicts: read the explanation and causes, apply a backup suggestion. The error disappears.
4. Switch views: Company, Pod, Brand, Process, Employee. In Brand view, NovaSkin shows Customer Support running every day (including holidays), Abandoned Cart closed on holidays, and 25 Dec has Kaya Care ACC open through an override.
5. **Change lab**: add an approved leave for Diya Nair (Kaya Care CS, sole holder) on 16 Dec → preview shows Kaya Care `BREACHED` → save → the roster returns to draft and the gap is listed → apply a backup suggestion.
6. **One of three**: add a new employee to NovaSkin CS in Configure (3 available, 2 required), then preview unavailability for Meera Iyer → NovaSkin `DEGRADED` (2 of 2, no shortfall). Without the extra employee the same change is `BREACHED`.
7. **Publish** is blocked while any error remains; resolve them first. Then unpublish, export CSV, and check History.

A fresh reset restores the seed data: `npm run demo:reset` (operator only).

---

## Deployment and rollback

<!-- Verify these steps on the real providers before submission (TASK-083). -->

- **Hosting:** Vercel project + a hosted PostgreSQL database. Preview and production use separate databases and connection strings.
- **Build:** `npm ci && npx prisma generate && npm run build`. Migrations run with `npm run db:migrate` (`prisma migrate deploy`) before the new version serves traffic; a failed migration fails the deploy.
- **First deploy:** set production env vars in Vercel, run migrations against the production database, seed once (`npm run db:seed`), check `/api/health`.
- **Writes during deploy:** migrations are backward compatible (add nullable columns first, remove later) so the previous release can still run on the new schema.
- **Rollback:** in Vercel, promote the previous deployment. If a migration introduced an incompatible change (avoid this), restore from the backup taken before the deploy.
- **Database restore:** documented procedure and a test restore are done once before submission (TASK-084). _Result: to be recorded here after the test._
- **Backups and billing alerts:** enabled on the database and hosting provider.

---

## Security and data

- This is an **open demo workspace**: no login, fictional data, anyone with the link can change data. A banner says this on every page.
- The reset-to-seed endpoint is **operator-only** (`POST /api/admin/demo-reset` with a bearer token). There is no reset button in the UI. The token is never sent to the browser.
- Every input is validated on the server with Zod; database constraints back the important rules.
- Security headers (HSTS, CSP, frame deny, nosniff, referrer and permissions policies) are set in `next.config.ts`.
- Logs are structured JSON with request IDs, no request bodies and no secrets. No analytics or error-tracking services are used.
- The test database is guarded: tests refuse to run unless the database name ends in `_test` and differs from `DATABASE_URL`.

Full threat model and checklist: [`docs/SECURITY.md`](docs/SECURITY.md).

---

## Assumptions

The PDF allows reasonable assumptions when information is missing. Each one below is configurable in the app or is a clear rule. Full list with reasoning: [`docs/ASSUMPTIONS.md`](docs/ASSUMPTIONS.md).

- **Data:** 34 fictional employees in 5 pods, 15 brands (12 single-resource, 3 multi-employee), 4 process types, 3 calendar patterns, 3 public holidays (company-wide; a brand-specific holiday is a date override), 4 requirement overrides.
- **Coverage counts heads**, not fractions: two people at 50% count as two available; allocation % is used only for the overlapping-shift rule (sum ≤ 100 on overlapping shifts).
- **Allocation:** a person who handles two overlapping processes takes 50% on each; one process takes 100%.
- **Shifts** are same-day only (no overnight shifts). A process with no shift window overlaps every other obligation.
- **Weekly offs:** most employees are flexible with a preferred weekday and a quota of 1 per week (one employee has 2). A few are fixed-day. Fixed offs are never moved; if one breaks coverage, it is flagged. Public holidays never count toward the quota; non-operating days count (setting).
- **Leaves/comp-offs:** only APPROVED records affect the roster; overlapping records are allowed and the order leave → comp-off → unavailability decides the status.
- **Preferences** in v1 are preferred weekly-off weekdays only.
- **A backup-only employee** has no regular obligations and works only when given a cover.
- **Holidays** are a single common list.
- **Manual edits** can only toggle working ↔ weekly off on non-locked days (or add/remove a cover). To work on an off-calendar day, use a requirement override.
- **No login**, single shared workspace, light theme, English only.
- **Overnight shifts, shift preferences, approval workflow, notifications, alternative plan comparison, AI explanations and Google Sheets export** are out of scope for v1.

---

## Tell us how you think (README questions)

_These answers describe the design as built. Verify each one against the final code before submission (TASK-090)._

**1. How did you model employees, brands, processes, pods, and their relationships?**

A Brand has Processes; each Process is one ProcessType operated for that Brand. A Process owns a CalendarProfile (seven weekday flags + holiday behaviour), a default minimum staff and an optional shift window, and it can have RequirementOverrides for a specific date or weekday. An Assignment links one Employee to one Process with an allocation percentage and a backup-only flag. Each Employee belongs to one Pod and has one Pod lead (a pod lead is also an employee and can hold assignments). I kept the brand operating calendar (what each process needs on a date) separate from the employee schedule (each person's status on a date: working, weekly off, public holiday, leave, comp-off, unavailable, non-operating), because the two follow different rules. A Roster is one month of day statuses plus date-specific cover assignments. Everything — names, rules, calendars, staffing, holidays, quotas — is stored as data; the code only holds the mechanisms. A single tenant is used; brands are the client dimension.

**2. How does your system generate a roster and decide whether it satisfies the constraints?**

Generation is deterministic. It resolves each process's effective requirement per date (date override → weekday override → holiday → calendar weekday flag), locks the days that come from approved inputs and calendars, places fixed weekly offs, then places flexible weekly offs one employee at a time, most-constrained employee first. An off is placed only on a day where coverage still holds, assuming not-yet-placed people are working; a backup cover may be attached if needed. Preferred weekdays come first, then the lightest off-load, then the most remaining slack, then the earliest date. The rest become working days. Then one shared validator checks the whole roster against seven hard constraints (coverage, locked inputs, weekly rest quota, fixed offs, overlapping allocations ≤ 100, active records only, one status per day) and four soft preferences. Hard violations are errors and block publishing; soft violations are warnings and never block. Characteristic inputs give the same output every time.

**3. How did you handle single-resource brands versus brands with multiple employees?**

The rules are the same for every brand; no special case exists in the validator. The brand's resource model is derived: 0 regular employees = unstaffed, 1 = single-resource, 2+ = multi-resource. The model only affects the order in which flexible offs are placed (single-resource employees first), a risk badge, and the INFO conflict for single-resource brands. When a single-resource employee is off, the brand's processes have no other regular employee, so the same coverage check reports gaps. The backup pool comes from the shared process type: an employee holding any assignment to the same process type in another brand or as a backup-only resource can cover, if the cover passes the allocation rule. This gives a real resolution path for the 80% of brands that have one person.

**4. What happens when an employee manages all processes for a brand but is unavailable on a required working day?**

Their approved leave or unavailability locks that day; the generator and manual edits never move it. Coverage for each process of the brand drops to zero available, so the validator raises a `NO_COVERAGE` error per process with the employee and the reason as the cause. If the person also serves another brand, a rollup `CROSS_BRAND_GAP` (not counted as an extra error) groups the effect. Suggestions then look for backup cover from active employees with the same process type who pass the 100% allocation rule (usually backup-only employees), or an added assignment; if none exists, a manual escalation explains what the manager must decide. In the change lab, the brand verdict is `BREACHED` and the gap preview appears before saving. Publishing stays blocked until it is resolved.

**5. How does your system handle conflicting requirements or insufficient staffing?**

It separates hard constraints from preferences: coverage, locked inputs, rest quota, fixed offs and overlapping allocations are errors; preferences and fairness are warnings. When required staff on a date exceeds the number of people assigned to the process, it emits `INFEASIBLE_REQUIREMENT` with the headcount deficit and does not also report a shortfall unless absences contribute. Shortfalls list every cause (weekly off, leave, comp-off, unavailability, not assigned). Each error gets suggestions that are dry-run validated against the same engine, ranked by fewest resulting errors, then same pod, same brand, lighter cover load and fewer changes; each suggestion comes with the exact request to apply it. Conflicts that cannot be solved automatically are never hidden: they stay as errors with a manual escalation. A roster can be saved in an unresolved state as a draft, but it cannot be published while any blocking error exists.

**6. Which parts of the process did you automate and which did you leave under human control, and why?**

Automated: computing effective requirements, locking approved inputs, the monthly generation and weekly-off placement, coverage calculation, all constraint checks, the impact preview for a change, draft suggestions with dry runs, and the publish check. Human: approving or rejecting leave and comp-offs, editing any non-locked day, choosing whether to apply a suggestion, configuring rules and people, deciding on unresolved conflicts, and publishing. I automated the computation because it must be consistent and repeatable, and people are slow and error-prone at checking hundreds of day × person combinations. I left the decisions with the manager because they need context that is not in the data (why a leave matters, who is willing to cover) and because someone must be accountable for the published roster. The system advises and blocks invalid publishes; it does not silently override approved inputs.

**7. If the company doubled its team and brand count, what would you change about your solution?**

The current design would still work at roughly double size: it builds one month of a few hundred employees, generation is bounded by the repair limit, and validation is a single pass over the month. The first changes would be operational: run generation as a background job with progress and safe retries instead of inside a request; persist the coverage matrix as a materialised view so views stay fast; add indexes on (roster, date), (employee, date) and (employee, leave range) (already in the schema); and cache configuration reads. The next changes would be about control: real accounts with roles (operations manager, pod lead, employee), per-pod permissions and an approval workflow, because a shared no-login workspace is only suitable for a demo. If the company became multi-tenant or needed multi-shift patterns, I would add an organisation column and move from the heuristic to a constraint solver, keeping the same validator as the final check.

**8. If you had one additional week to work on this, what would you improve first?**

First, real accounts with roles, an approval workflow for pod leads and managers, and notifications when a published roster changes. The biggest gap in the current version is that it is an open demo workspace with no accountability trail beyond the audit log; for production use, approval and notifications matter more than any scheduling feature. Second, explain and compare alternatives: show two or three candidate plans (for example, different weekly-off patterns) with their fairness and preference scores, and let the manager pick. Third, broaden shift support to overnight shifts and shift preferences, and make fairness a visible score. Fourth, an optimisation pass for weekly-off fairness and preference satisfaction (with the same validator as the gate), and exports to Excel/Google Sheets. AI explanations would come last: the current plain explanations are deterministic and testable.

---

## Approach note

The Smart Roster Management System is a deterministic rule engine behind a simple operations dashboard. All scheduling knowledge — brands, processes, calendar rules, staffing minimums, assignments and settings — is stored as data, not code. One shared validator checks every roster (whether generated, edited or previewed), reports conflicts with plain explanations and ranked, dry-run-validated suggestions, and blocks publishing while a hard error exists. The UI has five views built from one coverage matrix, a change lab that shows the per-brand impact of any change before it is saved, and it works on phone and desktop. It is a Next.js + TypeScript app on PostgreSQL, deployed on Vercel.

---

## Status and limitations

- Live URL: https://rosterly-68sk.vercel.app. Demo video link and measured generation time: <!-- FILL BEFORE SUBMIT: link, "generate + validate December 2026: median X ms" --> to be added before submission (TASK-090).
- Not built in v1: login and roles, approval workflow, notifications, alternative plan comparison, AI explanations, Google Sheets export, overnight shifts, shift preferences, preferred leave dates, analytics.
- No real personal data should be entered. The workspace is open to anyone with the link.

## License and attribution

Created by Nidhi Mahadik for the DataStraw internship assessment. Fictional sample data. No third-party content is included.

# DECISIONS.md — Architecture Decision Log

> Short record of decisions that shape the build. If a decision changes, add a new row; do not rewrite history.
> All ADRs are **Accepted** for v1 unless marked. Date: 2026-12-16 (document finalisation). Owner: Nidhi Mahadik.

| ADR | Decision | Main reason | Alternatives rejected |
|---|---|---|---|
| ADR-001 | Next.js (App Router) + TypeScript strict + Tailwind | One codebase for UI and API, easy Vercel deploy, fast to build a dense UI | Separate React + Express (two deploys); plain HTML/JS (slow to build forms) |
| ADR-002 | PostgreSQL + Prisma with migration files | Relational data with real constraints; hosted Postgres works with Vercel; Prisma keeps queries safe | SQLite (weak hosting story, weaker concurrency); Mongo (no joins/constraints, poor fit) |
| ADR-003 | Pure deterministic TypeScript rule engine in `src/domain`; no AI, no optimiser library | The problem is small and constraint-heavy; a deterministic rule engine is explainable, testable and cannot hallucinate; matches PDF T3/T4 | LLM-based scheduling (non-deterministic, hard to verify); ILP/CP solver (powerful but harder to explain, test and keep deterministic in the time available) |
| ADR-004 | Single shared validator is the only source of conflicts | Generator, manual edit, impact preview, publish and suggestions must never disagree | Per-feature validation code (drift, contradictions) |
| ADR-005 | No accounts in v1; one shared demo workspace with fictional data; accepted risk | Public URL must be testable with no setup; assessment is about scheduling logic | Simple shared password (weak, still no roles); real auth (time cost beyond scope) |
| ADR-006 | All business values are data (DB/seed); rules are mechanisms only | PDF S5 and "add new brands/processes/rules without code changes"; keeps engine testable on fixtures | Enums/constants in code for calendars and minimums |
| ADR-007 | One coverage matrix is the only read model for all five views | Views cannot disagree; one place to test | Per-view queries |
| ADR-008 | Calendar dates (`YYYY-MM-DD`), no time arithmetic; timezone setting used only for "today" | Scheduling is date-based; avoids DST and UTC bugs | timestamps with zone conversions |
| ADR-009 | Zod validation at every boundary (API and forms) | One schema set, strict input, clear errors, shared types | Manual validation; ORM errors to client |
| ADR-010 | Synchronous, bounded generation; no queues, caches or workers | Seed dataset is small; simpler deploy and fewer failure modes; bound with `maxRepairIterations` | Background job + polling (extra infrastructure for little gain) |
| ADR-011 | Deterministic conflict ids as canonical strings; canonical ordering everywhere | Readable in tests, stable across runs and across input ordering | Random UUIDs (unstable); hash (opaque, harder to debug) |
| ADR-012 | No soft delete; retire with `is_active = false`; hard delete only when unreferenced (FK RESTRICT) | Avoids unique-constraint traps and hidden rows; keeps history while inactive records stay visible | `deleted_at` soft delete (unique and query complexity) |
| ADR-013 | Demo reset is an operator-only endpoint with a bearer token; no UI button | Assessors do not need reset; keeping the token out of the browser removes the brute-force and CSRF surface; seed is restored by the owner before a demo | Open UI reset button (anyone can wipe); no reset (broken demo cannot be restored) |
| ADR-014 | Security headers in `next.config.ts`; DB-backed rate limits (heavy/mutate/read/reset); fail-open on limiter errors | Public app with no login needs basic abuse protection and browser protections; DB limiter survives serverless cold starts; availability matters more than strictness for a demo | No limits (cost/abuse risk); WAF/plan-dependent controls only; fail-closed limiter (breaks demo on limiter error) |
| ADR-015 | Vitest for unit/integration against real Postgres, Playwright for E2E | Domain tests need no DB; integration must test real constraints; E2E proves flows | Mocks only (miss DB behaviour); Cypress (heavier setup) |
| ADR-016 | Vercel for app + hosted Postgres; GitHub Actions CI; preview per PR with preview DB | Fast deploy, previews, separate environments | Manual deploy; single shared database for preview and production |
| ADR-017 | `expectedRevision` optimistic lock on roster mutations; config edits last-write-wins | Prevents lost updates on roster edits without complex locking UI; config edits are rare | Pessimistic locks (complex on serverless); no locking (silent overwrite) |

---

## Accepted risks

| Risk | Decision | Where mitigated |
|---|---|---|
| Anyone with the URL can change or break demo data | Accepted (ADR-005) | Banner, README, deactivate-not-delete, operator reset (`SECURITY.md` 2) |
| Rate-limit limiter fails open | Accepted (ADR-014) | Logged error; monitor not present in v1 |
| Preview deployments are public | Accepted | Fictional seed data only; separate preview DB |
| No approval workflow, notifications, alternative plans, AI explanations, Google Sheets export | Deferred (PRD 4) | Listed in README "If I had one more week" |
| Overnight shifts, shift preferences, preferred leave | Out of scope for v1 (ASSUMPTIONS A-07, A-15) | Documented in README assumptions |

## How to add a decision

Add a row with the next ADR number, the reason, and the alternative rejected. If it changes a rule in `DOMAIN_RULES.md`, update that file first. If it changes scope, update `PRD.md` too.

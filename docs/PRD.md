# PRD.md — Product Requirements Document

> **Owns:** WHAT we are building and WHY, scope, priorities, and the requirement traceability matrix.
> Scheduling semantics live in `DOMAIN_RULES.md`; build details in `ARCHITECTURE.md`; decisions in `ASSUMPTIONS.md` and `DECISIONS.md`; UI in `DESIGN.md`; verification in `TEST_PLAN.md`; security in `SECURITY.md`.

**Product:** Smart Roster Management System
**Context:** Hiring assignment for a technical internship (DataStraw). Expected effort 1.5–2 days of focused work; submission window 4 days from receipt (mail received Mon 14 Dec 2026 06:28 UTC). Working deadline decided by the owner: **Thursday 17 Dec 2026, 23:59 IST** (A-13).

---

## 1. Problem

A growing customer-experience and operations company runs support and operational processes for multiple D2C brands (customer support, abandoned-cart conversion, retention, non-delivery-report handling, and others). The team has at least 30 employees spread across brands, processes and pods led by pod leads.

- Most brands (roughly 80%) are handled by a single dedicated employee who covers every process of that brand. The remaining brands usually have two or three employees, often on different processes, sometimes sharing a process.
- Every brand has its own operating rules: some processes run 365 days including Sundays and public holidays, some run every day except public holidays, some are off on Sundays and public holidays. Different processes of the same brand can follow different rules.
- Each month the operations team must build a roster that respects weekly offs, public holidays, planned leaves, comp-offs, availability, process rules, and per-brand coverage.
- Manual planning does not scale: one weekly off can leave a brand uncovered, and one availability change can affect several brands.

**The objective is to solve the underlying scheduling problem, not to build a calendar or digitise a spreadsheet.**

---

## 2. Users

| User | Needs |
|---|---|
| **Operations manager** (primary) | Configure the team and rules, generate and validate the monthly roster, resolve conflicts, publish, handle changes. |
| **Pod lead** (secondary, view-focused) | See their pod's schedule and coverage. |
| **Employee** (secondary, view-focused) | See their own working days, offs, holidays and approved leaves. |
| **Assessor** (evaluation) | Open the public URL, explore sample data, test generation, conflicts and a change without setting anything up. |

No user accounts in v1 (ADR-005). The app is one shared demo workspace with fictional data. See `SECURITY.md` for the accepted risk and mitigations.

---

## 3. Goals and priorities

- **P1:** Reliable scheduling, accurate coverage, and clear conflict detection take priority over features and visual polish. A tool that produces an invalid roster silently is a failure; a plain tool that flags every problem is a success.
- **P2:** Everything a manager needs to change is configurable in the UI without code changes.
- **P3:** The author can explain every design choice (PDF section 5; README questions Q1–Q8).

---

## 4. Non-goals (out of scope for this release)

Approval workflows for pod leads and managers (O6); notifications when a published roster changes (O7); comparison of alternative roster plans (O5); AI-assisted explanations of conflicts (O9); user accounts, roles and authentication; mobile native app; payroll/attendance integration; computing comp-off accrual (approved comp-offs are an input); multi-company tenancy; background job infrastructure; error-tracking SaaS; analytics; external integrations.
These are listed in the traceability matrix with status `WON'T` or `COULD` so no requirement is silently dropped.

---

## 5. Priority legend

`MUST` — required for submission. `SHOULD` — build if the MUST set is complete and verified. `COULD` — only with spare time. `WON'T` — deliberately deferred; documented in README under "If I had one more week".

Time-cut order (if the schedule slips, drop in this order): rollback and restore drills → CSV export → fairness tie-breaker (generator still deterministic) → `autoRepairOnInputChange` → audit trail UI/API → full E2E set (keep E2E-01, E2E-02, E2E-03). Never cut: generation, validation with explanations, the five views, manual edit with re-validation, one change demonstration, publish gate, security controls S-01/S-02/S-04/S-05.

---

## 6. Requirement traceability matrix

Every point from the assessment is listed once, with an ID reused in `TASKS.md` and `TEST_PLAN.md`.

### 6.1 What you'll build (assessment section 2)

| ID | Requirement | Pri |
|---|---|---|
| W1 | Central database of employees, brands, processes, pods, pod leads and resource allocations | MUST |
| W2 | Working-day rules and minimum coverage requirements per brand and process | MUST |
| W3 | Configure employee availability, weekly offs, planned leaves, comp-offs and public holidays | MUST |
| W4 | Generate, or assist in generating, monthly rosters for the entire team | MUST |
| W5 | Schedule views at company, pod, brand, process and individual employee levels | MUST |
| W6 | Identify scheduling conflicts and coverage gaps before publishing | MUST |
| W7 | Make manual changes and validate their impact | MUST |
| W8 | Handle changes to employee availability or brand requirements without rebuilding the whole roster manually | MUST |
| W9 | Support at least 30 employees across multiple brands/processes, flexible for additional employees, brands and rules | MUST |

### 6.2 Core requirements (assessment section 3)

**A. Team, brand and process management**

| ID | Requirement | Pri |
|---|---|---|
| A1 | At least 30 employees | MUST |
| A2 | Multiple brands and operational pods | MUST |
| A3 | Multiple processes, with different processes assigned to different employees | MUST |
| A4 | One or more employees assigned to each brand | MUST |
| A5 | Pod leads responsible for overseeing their teams | MUST |
| A6 | Employees assigned to multiple brands or processes where applicable | MUST |
| A7 | Sample data reflects realistic staffing: ~80% of brands with one dedicated employee handling all processes; remaining brands with two or three employees, usually on different processes, with overlapping process assignments also represented; some processes needing more than one employee | MUST |
| A8 | Manager can add, edit or remove assignments without changing code | MUST |

**B. Client-specific working rules**

| ID | Requirement | Pri |
|---|---|---|
| B1 | 365-day operations including Sundays and public holidays | MUST |
| B2 | Daily operations with public holidays off | MUST |
| B3 | Sundays and public holidays off | MUST |
| B4 | Different coverage requirements for different processes within the same brand (e.g. one process seven days a week, another on a different schedule) | MUST |
| B5 | Minimum staffing requirements on specific days | MUST |
| B6 | Different weekly-off patterns for employees assigned to the same brand | MUST |
| B7 | Brand operating calendar is distinct from an individual employee's working schedule | MUST |

**C. Monthly roster generation**

| ID | Requirement | Pri |
|---|---|---|
| C1 | Manager selects a month and generates or prepares a roster for the entire team | MUST |
| C2.1 | Logic considers brand and process operating calendars | MUST |
| C2.2 | ...employee assignments and availability | MUST |
| C2.3 | ...weekly offs and applicable public holidays | MUST |
| C2.4 | ...planned leaves and approved comp-offs | MUST |
| C2.5 | ...minimum staffing and coverage requirements | MUST |
| C2.6 | ...employees working across multiple brands or processes | MUST |
| C2.7 | ...employee preferences where applicable | MUST |
| C3 | Roster shows who is working, who is off, and whether each brand and process has adequate coverage on each required working day | MUST |
| C4 | Does not assume every employee follows the same schedule or every brand operates on the same days | MUST |
| C5 | If requirements cannot all be satisfied, identify the conflict and explain what needs attention rather than silently producing an invalid roster | MUST |

**D. Conflict detection and validation (before finalising)**

| ID | Requirement | Pri |
|---|---|---|
| D1 | Brand or process requires coverage when no assigned employee is available | MUST |
| D2 | Employee assigned to overlapping responsibilities or incompatible shifts | MUST |
| D3 | Weekly offs or leave conflicting with required coverage | MUST |
| D4 | Insufficient staffing for a process on a particular day | MUST |
| D5 | Changes to an employee's schedule creating gaps across multiple brands | MUST |
| D6 | Configured scheduling rules or employee preferences violated | MUST |
| D7 | Distinguish mandatory constraints from preferences (required coverage beats a preferred weekly off) | MUST |
| D8 | Conflicts that cannot be resolved automatically are clearly flagged for the manager | MUST |

**E. Roster views and editing**

| ID | Requirement | Pri |
|---|---|---|
| E1 | Company-wide view: complete monthly roster across all pods | MUST |
| E2 | Pod-wise view: employees and schedules under each pod lead | MUST |
| E3 | Brand-wise view: assigned employees, processes and daily coverage | MUST |
| E4 | Process-wise view: staffing and working schedules per process | MUST |
| E5 | Employee-wise view: working days, weekly offs, holidays, approved leaves | MUST |
| E6 | Interface makes it easy to see who is working on a given day and whether a brand's requirements are met | MUST |
| E7 | Manager can edit assignments and schedules; the system validates the changes | MUST |

**F. Handling changes**

| ID | Requirement | Pri |
|---|---|---|
| F1 | Demonstrate at least one change after a roster has been generated | MUST |
| F2 | If an employee managing all processes of a brand becomes unavailable on a required day, flag the coverage gap and help identify a resolution | MUST |
| F3 | If one of three employees on a brand is unavailable, evaluate whether the remaining employees maintain required coverage | MUST |
| F4 | Support leave requests, changed approved leaves, and new brand operating requirements as change types | MUST |

### 6.3 Sample data and assumptions (assessment section 4)

| ID | Requirement | Pri |
|---|---|---|
| S1 | Realistic sample dataset with at least 30 employees across multiple brands, processes and pods | MUST |
| S2 | Dataset shows single-resource brands and multi-employee brands, including separate processes and shared processes | MUST |
| S3 | Fictional brand names, employee names, pods, calendars, weekly-off rules, holidays and coverage requirements are permitted | MUST |
| S4 | Missing information is handled by reasonable, clearly documented assumptions, and the relevant data is configurable | MUST |
| S5 | New brands, processes, employees and working rules can be added without major code changes | MUST |

### 6.4 Technology and architecture (assessment section 5)

| ID | Requirement | Pri |
|---|---|---|
| T1 | Technology stack is the author's choice | MUST |
| T2 | AI-assisted development tools are allowed | MUST |
| T3 | Deterministic logic, optimisation or AI workflows (or a mix) are allowed | MUST |
| T4 | Author can explain how the system works and why the approach was chosen | MUST |

### 6.5 Optional extras (assessment section 6)

| ID | Requirement | Pri | Notes |
|---|---|---|---|
| O1 | Fair distribution of weekly offs | SHOULD | SC-02 tie-breaker in generator |
| O2 | Preference-based scheduling | MUST | Optional in the PDF. Treated as MUST because C2.7/D7 require preference handling. Scope: preferred weekly-off weekdays (SC-01). |
| O3 | Automatic roster regeneration after approved leave or availability change | SHOULD | `autoRepairOnInputChange` setting (default false) |
| O4 | Backup resource recommendations | MUST | Optional in the PDF. Treated as MUST because F2 requires a resolution path. `BACKUP_COVER` + `ADD_ASSIGNMENT` suggestions and a `BACKUP_COVER` generator step. |
| O5 | Comparison of alternative roster plans | WON'T | Deferred |
| O6 | Approval workflows for pod leads and operations managers | WON'T | Deferred |
| O7 | Notifications when a published roster changes | WON'T | Deferred |
| O8 | Export rosters to CSV (Excel-compatible) | SHOULD | Google Sheets export deferred |
| O9 | AI-assisted explanations of scheduling conflicts | WON'T | Deterministic templated explanations are MUST via C5/D8 |
| O10 | Add brands, pods and processes dynamically | MUST | Delivered by CRUD configuration (A8, S5) |

**Scope note (decision C-03):** O2 and O4 are optional in the PDF. We keep them as MUST because the core requirements already need preferences (D7) and a way to resolve a single-resource gap (F2). If time runs short, reduce O4 to `BACKUP_COVER` + `MANUAL_ESCALATION` (drop `ADD_ASSIGNMENT`) and say so in README.

### 6.6 Deployment and submission (assessment sections 7 and 9)

| ID | Requirement | Pri |
|---|---|---|
| SUB1 | Deployed, publicly accessible application with realistic sample data, testable without a development environment | MUST |
| SUB2 | GitHub repository with source, README, setup instructions and `.env.example` (if applicable) | MUST |
| SUB3 | Demo video of 3–5 minutes showing roster generation, different brand schedules, conflict detection, and handling of a change | MUST |
| SUB4 | Approach note: short explanation of solution, architecture and key decisions | MUST |
| SUB5 | Accessible LinkedIn profile link | MUST |
| SUB6 | README section answering the eight "Tell us how you think" questions (Q1–Q8) | MUST |
| SUB7 | Submission email with the required recipients, CC and subject, containing application URL, GitHub repository, working LinkedIn link, and a 2–3 sentence approach note | MUST |
| SUB8 | Complete within the stated submission window | MUST |

### 6.7 README questions (assessment section 8)

| ID | Question |
|---|---|
| Q1 | How did you model employees, brands, processes, pods and their relationships? |
| Q2 | How does the system generate a roster and decide whether it satisfies the constraints? |
| Q3 | How did you handle single-resource brands versus brands with multiple employees? |
| Q4 | What happens when an employee manages all processes for a brand but is unavailable on a required working day? |
| Q5 | How does the system handle conflicting requirements or insufficient staffing? |
| Q6 | Which parts did you automate and which did you leave under human control, and why? |
| Q7 | If the company doubled its team and brand count, what would you change? |
| Q8 | With one additional week, what would you improve first? |

All eight are MUST. Draft answers are in `README.md`; TASK-090 requires checking them against the final implementation before submission.

### 6.8 What the assessors look for (assessment section 10)

| ID | Criterion | How we address it |
|---|---|---|
| P1 | Reliable scheduling logic and clear conflict detection beat a visually impressive interface that generates invalid rosters | Single shared validator; publish gate; test plan weighted to the domain layer |
| P2 | Solve the operational problem, not just the interface | Domain engine is pure, tested and documented first |
| P3 | Take an open-ended problem, understand constraints, use modern tools effectively, build a working solution, explain decisions | `DECISIONS.md`, `ASSUMPTIONS.md`, README answers, demo video |

---

## 7. Functional scope summary (MUST unless marked)

1. **Configuration** (W1, W2, W3, A1–A8, B1–B7, S5, O10): CRUD for pods, employees (with pod, policy, preferences), brands, process types, processes (calendar profile, minimum staffing, shift window), calendar profiles, requirement overrides, assignments (allocation, backup-only), holidays, settings.
2. **Availability** (W3, C2.4, F4): leaves, comp-offs and unavailability with approval status (only APPROVED affects the roster); leave requests can be impact-previewed before approval.
3. **Generation** (W4, C1–C5, O1, O2, O3): month selection; modes `FULL`, `PRESERVE_MANUAL`, `REPAIR_WINDOW`; deterministic.
4. **Validation** (W6, D1–D8): one validator, ten conflict codes, severities ERROR/WARNING/INFO, explanations, suggestions.
5. **Views** (W5, E1–E6): company, pod, brand, process, employee, all from one coverage read model; day inspector shows who works a given day.
6. **Editing** (W7, E7): toggle WORKING ↔ WEEKLY_OFF, add/remove cover; instant validation delta.
7. **Change handling** (W8, F1–F4): impact preview, input-triggered recompute, verdicts MAINTAINED / DEGRADED / BREACHED, suggestions, repair.
8. **Publishing:** blocked while any non-rollup ERROR exists; WARNING/INFO/rollup do not block. Unpublish returns to DRAFT.
9. **Export** (O8, SHOULD): roster and conflicts as CSV.
10. **Demo support** (SUB1): realistic seed data and a token-gated reset-to-seed (operator script; UI button only when explicitly enabled).
11. **Audit trail:** every roster mutation and saved change writes an audit entry; read-only list per roster month.

---

## 8. Non-functional requirements

| Area | Requirement |
|---|---|
| Correctness | Deterministic output; one validator used by generator, edits and impact analysis; incremental validation equals full validation on the affected scope. |
| Performance | Generating and validating one month for the seed dataset completes within an interactive budget (target: a few seconds on ordinary hardware), measured and recorded in README rather than enforced in code. Design remains sensible at double the team and brand count (Q7). |
| Configurability | No business value hardcoded (`DOMAIN_RULES.md` section 2); enforced by a review checklist and a static scan (TC-36). |
| Accessibility | WCAG 2.1 AA: labels, keyboard navigation, visible focus, contrast; status never conveyed by colour alone. |
| Responsiveness | Works at 375 px, 768 px and 1440 px. |
| Reliability | Standard error format, no stack traces to clients, health endpoints, startup config validation, transactional writes, `expectedRevision` locking. |
| Security | `SECURITY.md`: server-side Zod validation on every input; secrets only in environment variables; security headers; token-gated reset; rate limits on expensive endpoints; no data in logs. |
| Observability | Structured JSON logs with request IDs and redaction. |
| Maintainability | Layered architecture, pure domain layer, small commits, docs kept current. |

---

## 9. Success criteria

An assessor can, without installing anything:
1. Open the public URL and see realistic data for at least 30 employees, mixed single-resource and multi-employee brands, and the three calendar patterns.
2. Pick a month, generate a roster, and read who is working, who is off, and whether each process is covered.
3. See conflicts and gaps with plain-language explanations and ranked resolution suggestions.
4. Switch between company, pod, brand, process and employee views and see consistent data.
5. Edit a day and watch validation update immediately.
6. Add leave for a single-resource employee on a required day and see the gap flagged with options; do the same for one of three employees on a brand and see the verdict.
7. Add a new brand, process or rule through the UI and include it in the next generation.
8. Read the README, approach note and decision log and understand why the system works as it does.

**Demo baseline (seed):** the seeded December 2026 roster shows at least one real ERROR on a single-resource brand with at least one working backup suggestion, plus WARNINGs and one INFO. This makes the conflict panel and the change flow demonstrable without setup.

---

## 10. Deliverables

Deployed app (SUB1) · repository with README, setup, `.env.example` (SUB2) · demo video (SUB3) · approach note (SUB4, in README) · LinkedIn link (SUB5) · README answers (SUB6) · submission email (SUB7). The submission checklist and email template are kept **outside the public repo** (`SUBMISSION_CHECKLIST.md`, contains recipient addresses).

---

## 11. Document set

| File | Owns |
|---|---|
| `README.md` | Entry point, setup, deployment, approach note, Q1–Q8 answers |
| `docs/PRD.md` | This file: what/why, scope, traceability |
| `docs/DOMAIN_RULES.md` | Scheduling semantics (wins on conflicts) |
| `docs/ARCHITECTURE.md` | Stack, data model, API, configuration, CI/CD |
| `docs/DESIGN.md` | Screens, components, tokens, accessibility |
| `docs/TEST_PLAN.md` | Test IDs and verification |
| `docs/SECURITY.md` | Threat model, controls, security checklist |
| `docs/SEED_DATA_SPEC.md` | Seed dataset requirements |
| `docs/ASSUMPTIONS.md` | Answers to open questions (A-01…A-24) |
| `docs/DECISIONS.md` | ADR log |
| `docs/TASKS.md` | Ordered build plan |
| `docs/BUILD_LOG.md` | Work log: what changed in each work block, checks run, next task |
| `RULES.md` | Working rules and definition of done |
| `AGENTS.md` | Entry point for AI coding agents |

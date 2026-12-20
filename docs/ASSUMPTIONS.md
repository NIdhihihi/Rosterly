# ASSUMPTIONS.md — Decisions on gaps in the problem statement

> The PDF says: "Not all the information required to produce a valid roster will necessarily be provided. Make reasonable assumptions, document them clearly, and ensure that the application allows the relevant information to be configured."
> Each item below was flagged in the document review and is **decided**. Every assumption is either configurable in the app or a clear, testable rule.

Status: all items are final for v1. If implementation shows an item is wrong, change it here first, then in `DOMAIN_RULES.md`/`ARCHITECTURE.md`, and add or change a test.

---

## A. Scheduling and data assumptions

| ID | Question | Decision | Where it lives |
|---|---|---|---|
| A-01 | How can an employee with only backup-only assignments ever work as a backup? | Such an employee has no regular obligations and gets `PUBLIC_HOLIDAY`/`NON_OPERATING`. A cover assignment turns that date into `WORKING`; removing the cover reverts the day. Backup candidates include these employees on `NON_OPERATING`/`PUBLIC_HOLIDAY` dates. | DOMAIN_RULES 4 row 4, 11 |
| A-02 | Can the generator place an off on a day the employee holds a manual cover? | No. Any cover assignment (generated or manual) on a date blocks an off on that date. | DOMAIN_RULES 8.2 |
| A-03 | What if a fixed weekly-off weekday is a public holiday or non-operating day? | The locked status (`PUBLIC_HOLIDAY`/`NON_OPERATING`) wins. It is not moved and not flagged. Fixed employees have no weekly quota. | DOMAIN_RULES 4, 8.4 |
| A-04 | `INFEASIBLE_REQUIREMENT` says "even if everyone worked", but backup cover can fill it. | The conflict means the regular team cannot meet the requirement. Its explanation says backup cover or a new assignment may fix it. `BACKUP_COVER` and `ADD_ASSIGNMENT` suggestions are offered. | DOMAIN_RULES 7, 11 |
| A-05 | Which months revert from PUBLISHED to DRAFT when an input or configuration changes? | Only existing roster months where at least one entry, requirement or cover can differ. A change with no affected date touches nothing (name-only edits touch nothing). A save that touches no roster writes no audit row. The response `impact` is `{ month, impact }[]` (`[]` when no roster is touched). | DOMAIN_RULES 10 |
| A-06 | When is a brand verdict `DEGRADED`? | When no new shortfall exists, but a (process, date) goes `COVERED` → `AT_MINIMUM`, or a process starts operating on a date and is `AT_MINIMUM`. Staying `AT_MINIMUM` is `MAINTAINED`. A new shortfall is `BREACHED`. | DOMAIN_RULES 10 |
| A-07 | Are overnight shifts (e.g. 22:00–06:00) supported? | No. Shifts are same-day with `end > start`. Overnight shifts would need a wrap-around overlap rule; out of scope for v1. | DOMAIN_RULES 6, 15; ARCHITECTURE 4 |
| A-08 | Do backup-only assignments create work obligations? | No. They are ignored by HC-05 and coverage. They only make the employee a backup candidate. | DOMAIN_RULES 6 |
| A-09 | What happens when an employee is deactivated? | An active pod lead cannot be deactivated until a new lead is set (409). Deactivation removes that employee's roster entries and covers from all rosters, recomputes and returns impact; touched PUBLISHED rosters become DRAFT. Assignments stay but are ignored by the engine. Reactivation affects future generate/repair only. | DOMAIN_RULES 10 |
| A-10 | How is soft delete handled with unique names and codes? | No soft delete. Retire with `is_active = false`. Hard delete is allowed only when nothing references the row (FK RESTRICT → 409). | ARCHITECTURE 4, ADR-012 |
| A-11 | Are holidays company-wide or per brand? | Company-wide list. A brand- or process-specific holiday is a DATE requirement override (`operates = false`). | DOMAIN_RULES 3; SEED_DATA_SPEC |
| A-12 | The PDF prints the CC as `talent@datastraw` without a domain. | Use `talent@datastraw.in` (the only domain used by the other recipients) and verify against the original mail body before sending. | `files/private/SUBMISSION_CHECKLIST.md` |
| A-13 | What is the exact deadline? | **Decided (owner, 2026-12-16): Thursday 17 Dec 2026, 23:59 IST.** No HR confirmation; the owner chose this date as the deadline. Submit before this time. | PRD header, RULES 15, TASKS |
| A-14 | Are overlapping leave/comp-off/unavailability records allowed? | Yes. Resolution order decides the status (`LEAVE` > `COMP_OFF` > `UNAVAILABLE`). No error is raised for overlap. | DOMAIN_RULES 4 |
| A-15 | What does "employee preferences" cover? | Preferred weekly-off weekdays only (SC-01). Shift preferences and preferred leave dates are out of scope. | DOMAIN_RULES 6, 15 |
| A-16 | Can a manager set a day to WORKING when it is `NON_OPERATING` or `PUBLIC_HOLIDAY`? | No. Manual edit only toggles `WORKING` ↔ `WEEKLY_OFF` on non-locked statuses. To work on an off-calendar day, change the requirement override or add a cover. | DOMAIN_RULES 4, 9 |
| A-17 | How are week segments counted at month edges? | A week segment is the part of a `weekStartsOn` week inside the month. Required rest for a partial segment is `floor(quota × segmentDays ÷ 7)`. Days of the same week in another month are ignored. | DOMAIN_RULES 8.4 |
| A-18 | A brand-specific process type has only one holder, so no backup exists. How does the demo show F2? | Process types are shared across brands (CS, ACC, Retention, NDR). The seed gives every process type a backup pool with a backup-only employee who can cover. | SEED_DATA_SPEC |
| A-19 | Does allocation percentage reduce coverage weight? | No. Coverage counts heads. Allocation is used only by HC-05. | DOMAIN_RULES 5 |
| A-20 | How is "today" defined? | Only for display, from the `timezone` setting (`Asia/Kolkata` in seed). Scheduling uses plain calendar dates and never reads the clock. | DOMAIN_RULES 13 |
| A-21 | Which months can be generated, and what if there are no active employees? | `YYYY-MM` from 2020-01 to 2035-12. No active employees → 400 `VALIDATION_ERROR`. No active processes → allowed (all employees `NON_OPERATING`, no conflicts). | ARCHITECTURE 7.3; DOMAIN_RULES 3 |
| A-22 | Can `minStaff` be 0 on an operating day? | Yes. Required staff is 0, coverage is `NOT_REQUIRED`; a cover on that day gives `COVER_NOT_REQUIRED` warning. | DOMAIN_RULES 3, 7 |
| A-23 | How does the UI list months that have rosters? | `GET /api/v1/rosters` returns existing months and status. The month selector can still open any month; an empty month shows the "no roster yet" state. | ARCHITECTURE 7.3; DESIGN 4.1 |
| A-24 | Is the audit trail readable? | Yes. `GET /api/v1/rosters/{month}/audit`, read-only, newest first. Every roster mutation and saved change writes one entry. | ARCHITECTURE 7.3; DOMAIN_RULES 9, 10 |

## B. Review contradiction decisions

| ID | Decision |
|---|---|
| C-01 | Resolved by A-01 and DOMAIN_RULES 4 row 4. |
| C-02 | Publish gate counts non-rollup ERRORs only. A rollup never blocks on its own. |
| C-03 | O2 and O4 stay MUST (PDF optional) because C2.7/D7 and F2 need them. Cut rule in PRD 5. |
| C-04 | Schedule replanned in TASKS.md starting Wed 16 Dec 2026. |
| C-05 | All missing documents are now written and in `docs/`. |
| C-06 | All documents live in `docs/`; README, RULES.md and AGENTS.md are at the repo root. |

## C. Product and delivery assumptions

| ID | Assumption |
|---|---|
| B-01 | Seed data is fictional (PDF allows it). No real personal data is stored. |
| B-02 | The demo is one shared workspace with no login. Anyone can edit. This is accepted for the assessment because data is fictional and reset exists. See `SECURITY.md`. |
| B-03 | The demo month is December 2026. The seed includes public holidays on 2026-12-25, 2027-01-01 and 2027-01-26. |
| B-04 | The seed makes the fresh December 2026 generate show at least one real ERROR with a backup suggestion, so conflicts and resolution are demonstrable. |
| B-05 | The app targets modern evergreen browsers. No Internet Explorer support. |
| B-06 | English only, light theme only. |
| B-07 | The submission checklist stays outside the public repository. |

## D. Limits used in code (input safety, not business rules)

| Limit | Value |
|---|---|
| Month range | 2020-01 to 2035-12 |
| JSON body size | 100 KB |
| Page size | default 50, max 100 |
| Batch entry edits | 1–500 |
| Allocation | 1–100 |
| Min staff | 0–100 |
| Weekly quota | 0–7 |
| `maxRepairIterations` | 0–1000 |
| `suggestionsPerConflict` | 0–20 |
| Shift times | same day, `end > start` |
| Rate limits | see ARCHITECTURE 7.6 |

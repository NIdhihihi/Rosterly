# DOMAIN_RULES.md — Scheduling Rules (Single Source of Truth)

> **Owns:** the meaning of every scheduling term, constraint, conflict code, resolution rule and algorithm step.
> **If any other document disagrees with this file about scheduling behaviour, this file wins** and the other document must be corrected.
> Related: `PRD.md` (what/why), `ARCHITECTURE.md` (how it is built), `ASSUMPTIONS.md` (decisions on gaps), `SEED_DATA_SPEC.md` (data), `TEST_PLAN.md` (verification).

**Final status:** all open questions from the document review are resolved in this version. The IDs in brackets (`A-xx`) refer to `ASSUMPTIONS.md`.

---

## 1. Glossary (canonical terms — use these exact words everywhere)

| Term | Meaning |
|---|---|
| **Brand** | A client/D2C brand the company serves. |
| **ProcessType** | A catalogue entry describing a kind of work (e.g. Customer Support, Abandoned Cart Conversion, Retention, NDR). It is **data**, not code. It also acts as the "skill" used to find backup candidates. |
| **Process** | One ProcessType operated for one Brand. It owns an operating calendar profile, a default minimum staffing, and an optional shift window. |
| **Pod** | A group of employees managed by one pod lead. |
| **Pod lead** | An Employee referenced by a Pod as its lead. A pod lead is also a normal employee (may have assignments). |
| **Regular assignment** | An Assignment with `isBackupOnly = false`. |
| **Backup-only assignment** | An Assignment with `isBackupOnly = true`. It creates no work obligation on its own. It makes the employee a backup candidate for that process type. |
| **Obligation** | On a WORKING day: every regular assignment of the employee to an active, operating process, plus every cover assignment held by the employee on that date. |
| **Calendar profile** | Reusable operating pattern: which weekdays (ISO 1–7) operate + how public holidays are treated. |
| **Requirement override** | Per-process exception that changes `operates` and/or `minStaff` for a specific DATE or a recurring WEEKDAY. |
| **Effective requirement** | The resolved `{operates, requiredStaff}` of a Process on a date (section 3). |
| **Brand operating calendar** | What the Brand's Processes require (effective requirements). |
| **Employee working schedule** | What an individual Employee does each day (day status, section 4). **These two are deliberately separate concepts.** |
| **Roster** | One month of day statuses for all active employees, plus cover assignments. |
| **Cover assignment** | A date-specific assignment of an Employee to cover a Process on one date. It has its own `origin` (`GENERATED` or `MANUAL`). |
| **Coverage** | Number of available employees for a Process on a date versus its required staff. |
| **Hard constraint (HC)** | Must hold; violations are ERROR conflicts. Non-rollup errors block publishing. |
| **Soft constraint (SC)** | Preference; violations are WARNING conflicts and never block publishing. |
| **Rollup conflict** | A conflict that summarises other conflicts (only `CROSS_BRAND_GAP`). It is excluded from severity counts and from the publish gate. |
| **Backup-only employee** | An employee whose active assignments are all backup-only (or who has none). |

---

## 2. What is data and what is code (the "no hardcoding" contract)

**Stored as data (editable in the UI or seed, no code change):** employees, pods, pod leads, brands, process types, processes, calendar profiles, calendar day flags, holiday behaviour, requirement overrides, minimum staffing, shift windows, assignments, allocations, backup-only flags, weekly-off policy and preferences, holidays, leaves, comp-offs, unavailability, and all **settings** (section 14).

**Stored as code (a closed set of mechanisms, never business values):**
- enum identifiers: day statuses, origins, conflict codes, severities, coverage statuses, suggestion types, modes, policy values, status values;
- the evaluation logic itself (resolvers, validator, generator, suggestions, impact analysis);
- message catalogue keys and message templates.

**Forbidden in code:** brand names, process names, employee names, weekday-specific logic such as "Sunday is off", fixed staffing numbers, holiday dates, shift times, thresholds, iteration limits, allocation defaults, and week-start assumptions. All of these come from data or settings. The only numeric limits in code are input-safety bounds (e.g. allocation 1–100, page size ≤ 100, month range 2020-01 to 2035-12).

**Deployment values** (URLs, database URLs, log level, tokens, rate-limit windows) come from environment variables or deployment configuration only (`ARCHITECTURE.md` section 9).

---

## 3. Effective requirement of a Process on a date

Resolved in this exact order (first rule that decides wins for each field):

1. **`operates`**
   1. If a **DATE** override sets `operates` → use it.
   2. Else if a **WEEKDAY** override sets `operates` → use it.
   3. Else if the date is a public holiday and the calendar profile's holiday behaviour is `CLOSED` → `false`.
   4. Else → the calendar profile's flag for that weekday.
   - Holiday behaviour `OPERATES` means holidays have **no special effect**; the weekday flag alone decides.
2. **`requiredStaff`**
   - If `operates` is false → `0`.
   - Else DATE override `minStaff` → else WEEKDAY override `minStaff` → else the Process's default minimum staff.
   - A `minStaff` of `0` is allowed. It gives a required staff of 0 while the process is operating (coverage status `NOT_REQUIRED`).

Inactive processes and processes of inactive brands do not produce requirements.

Weekdays use ISO numbering (1 = Monday … 7 = Sunday). Which day starts a week comes from the `weekStartsOn` setting.

Example profiles (all are **data records**, names are illustrative): *every day including holidays* (all weekday flags true, holidays `OPERATES`); *every day except holidays* (all flags true, holidays `CLOSED`); *Sundays and holidays off* (Sunday flag false, holidays `CLOSED`).

Public holidays are a single company-wide list (`holiday` table). A brand-specific holiday is modelled with a DATE requirement override. (A-11)

---

## 4. Day status of an Employee (the employee working schedule)

Allowed statuses: `WORKING`, `WEEKLY_OFF`, `PUBLIC_HOLIDAY`, `LEAVE`, `COMP_OFF`, `UNAVAILABLE`, `NON_OPERATING`.
Allowed origins: `INPUT_LOCKED` (derived from approved inputs or calendar/assignments, no manager choice), `GENERATED`, `MANUAL`.

"Own regular processes" below means processes linked by an active, non-backup-only assignment, where the process and its brand are active.

Resolution order for each (active employee, date); the first match wins:

| # | Condition | Status | Origin |
|---|---|---|---|
| 1 | An APPROVED leave covers the date | `LEAVE` | `INPUT_LOCKED` |
| 2 | An APPROVED comp-off exists on the date | `COMP_OFF` | `INPUT_LOCKED` |
| 3 | An unavailability record exists on the date | `UNAVAILABLE` | `INPUT_LOCKED` |
| 4 | The employee holds a cover assignment on the date **and** has no own regular processes at all | `WORKING` | `GENERATED` or `MANUAL` (origin of the cover) |
| 5 | None of the employee's own regular processes operates, and the date is a public holiday | `PUBLIC_HOLIDAY` | `INPUT_LOCKED` |
| 6 | None of the employee's own regular processes operates (not a public holiday) | `NON_OPERATING` | `INPUT_LOCKED` |
| 7 | Policy `FIXED_DAYS` and the weekday is one of the fixed weekdays (and the employee has at least one own regular process) | `WEEKLY_OFF` | `GENERATED` |
| 8 | Generator places a flexible weekly off (section 8) | `WEEKLY_OFF` | `GENERATED` |
| 9 | Manager manual edit | `WORKING` or `WEEKLY_OFF` | `MANUAL` |
| 10 | Otherwise | `WORKING` | `GENERATED` |

Rules:
- Only `APPROVED` leave and comp-off count. `REQUESTED`, `REJECTED` and `CANCELLED` records are ignored by the roster. Overlapping approved leave, comp-off and unavailability records are allowed; the first row in the table decides the status. (A-14)
- **HC-02:** INPUT_LOCKED entries can never be changed by the generator or by manual edit. They change only when the underlying input or configuration changes.
- **Backup-only employees (row 4):** an employee with only backup-only assignments (or no assignments) has no own regular processes. Without a cover, rows 5–6 give `PUBLIC_HOLIDAY` or `NON_OPERATING` for every date. When a cover assignment is placed on them for a date, that date becomes `WORKING`. When the cover is removed, the date returns to the row 5–6 result. This is the only way a backup-only employee works. (A-01)
- **Cover for an employee with regular processes:** the cover does not change the day status. It adds an obligation on a `WORKING` day and is subject to HC-05. A cover on a non-working or locked day for such an employee is rejected by the validator as a coverage cause problem (`COVER_NOT_REQUIRED` is separate — see section 7).
- A public holiday does **not** automatically stop an employee from working: if any of their processes operates that day (for example a 365-day process, or a DATE override with `operates = true`), they are scheduled normally.
- Fixed employees (policy `FIXED_DAYS`) have no weekly rest quota; their policy defines their offs exactly (HC-04). If a fixed weekday falls on a public holiday or non-operating day, rows 5–6 win and the day is not `WEEKLY_OFF`. It is not moved and not flagged. (A-03)
- Manual edits may only change a day whose current status is `WORKING` or `WEEKLY_OFF` with origin `GENERATED` or `MANUAL`. They cannot change `LEAVE`, `COMP_OFF`, `UNAVAILABLE`, `PUBLIC_HOLIDAY`, `NON_OPERATING`, or any `INPUT_LOCKED` entry. (A-16)

---

## 5. Coverage

For a Process `p` on date `d`:
- `required` = effective `requiredStaff` (section 3).
- `available` = count of distinct active employees whose status on `d` is `WORKING` and who either hold an active regular assignment to `p`, **or** hold a cover assignment to `p` on `d`.
- Each available employee counts as **one head**. Allocation percentage is used only by HC-05. (A-19)
- `coverageStatus`:
  - `NOT_REQUIRED` — `required = 0`
  - `GAP` — `available < required`
  - `AT_MINIMUM` — `available = required` and `required > 0`
  - `COVERED` — `available > required`

A Brand's status on a date is the worst status among its operating active Processes, in the order `GAP` < `AT_MINIMUM` < `COVERED` (worst first). If no process operates, the brand status is `NOT_REQUIRED`.

The coverage matrix (process × date) is the **only** read model used by all five views and by inventory counts, so views can never disagree.

---

## 6. Constraints

### Hard constraints (ERROR, block publishing unless stated)

| ID | Rule |
|---|---|
| **HC-01** | For every operating Process and date, `available ≥ required`. |
| **HC-02** | Approved inputs (leave, comp-off, unavailability) and calendar/assignment-derived locked statuses are never overridden. Holidays change only through configuration. |
| **HC-03** | Each **flexible** employee has their weekly rest quota satisfied per week segment (section 8.4). |
| **HC-04** | Configured **fixed** weekly-off weekdays are honoured. If honouring them breaks HC-01, the validator flags it; nothing silently moves them. |
| **HC-05** | On a `WORKING` day, the employee's obligations whose shift windows overlap must have allocation percentages summing to ≤ 100. A process with no shift window counts as overlapping with every other obligation. Shifts are same-day only (start < end). Overlap = `max(starts) < min(ends)`. |
| **HC-06** | Only active employees, active brands and active processes participate; assignments must reference active records. |
| **HC-07** | An active employee has exactly one status per date in a roster (enforced by a database uniqueness constraint). |

Notes for HC-05:
- Allocation is the share of the employee's working time. An employee who handles two overlapping processes takes a split such as 50% + 50%; an employee who handles one process takes 100%. The seed data follows this rule.
- Obligations are regular assignments to active operating processes plus cover assignments on that date.
- Backup-only assignments are not obligations and are not checked by HC-05.
- A cover assignment whose covered process is not operating on the date is still stored and raises `COVER_NOT_REQUIRED` (WARNING); it is ignored when computing obligations and coverage. (A-08)

### Soft constraints (WARNING, never block publishing)

| ID | Rule |
|---|---|
| **SC-01** | Respect an employee's preferred weekly-off weekdays. |
| **SC-02** | Spread weekly offs fairly: flatten off-load per date and balance offs across employees. |
| **SC-03** | Prefer same-pod, then same-brand backup candidates. |
| **SC-04** | Prefer solutions that change the fewest existing entries (stability). |

### Priority
**HC always beats SC.** Example: a required coverage day takes priority over a preferred weekly-off weekday; the generator moves the off day and raises `PREFERENCE_VIOLATED` (WARNING) if it cannot honour the preference.

---

## 7. Conflict catalogue

Severities: `ERROR` (blocks publish unless it is a rollup), `WARNING` (shown, does not block), `INFO` (risk indicator).

| Code | Severity | Raised when | Requirement(s) |
|---|---|---|---|
| `NO_COVERAGE` | ERROR | Process requires staff on a date and `available = 0` (and the only-cause `NOT_ASSIGNED` case does not apply — see de-duplication) | HC-01, D1, D4 |
| `BELOW_MINIMUM` | ERROR | `0 < available < required` (same de-duplication) | HC-01, D4 |
| `UNSTAFFED_PROCESS` | ERROR | An active process has no active regular (non-backup-only) assignment | HC-06, D1 |
| `INFEASIBLE_REQUIREMENT` | ERROR | Required staff on a date exceeds the number of active regular employees assigned to the process (even if everyone worked). Explanation says that backup cover or a new assignment may resolve it. | C5, D6, A-04 |
| `OVERLAPPING_ASSIGNMENT` | ERROR | HC-05 is violated for an employee on a date | HC-05, D2 |
| `WEEKLY_OFF_QUOTA_VIOLATION` | ERROR | HC-03 is not satisfied for a flexible employee in a week segment | HC-03, D6 |
| `CROSS_BRAND_GAP` | ERROR (**rollup**) | One employee's non-working status causes shortfalls in ≥ 2 brands on a date | D5 |
| `COVER_NOT_REQUIRED` | WARNING | A cover assignment exists for a process on a date whose effective requirement is 0, or the covered process is not operating; the manager decides whether to remove it | D6, F4 |
| `PREFERENCE_VIOLATED` | WARNING | SC-01 not honoured | SC-01, D6, D7 |
| `SINGLE_POINT_OF_FAILURE` | INFO | A brand is `SINGLE_RESOURCE` (exactly one active regular employee) and has at least one active operating process with required staff > 0 on at least one date of the roster month. One conflict per brand per month (scope: brandId, no date). | D5 |

**Publish gate (A-02/C-02):** publishing is blocked while any **non-rollup** `ERROR` conflict exists. `CROSS_BRAND_GAP` is always accompanied by the underlying shortfall conflicts, is excluded from severity counts, and never blocks on its own. WARNING and INFO never block.

**Shortfall causes.** `NO_COVERAGE`, `BELOW_MINIMUM` and `CROSS_BRAND_GAP` carry a `causes` list. Each cause is `{ type, employeeId? }` where `type` is one of `WEEKLY_OFF`, `LEAVE`, `COMP_OFF`, `UNAVAILABLE`, `NON_OPERATING`, `NOT_ASSIGNED` (plus the affected employee for the status types; `NOT_ASSIGNED` has no employee). This explains weekly-off-versus-coverage and leave-versus-coverage clashes (D3).
- `NOT_ASSIGNED` deficit = `max(0, required − number of active regular employees assigned to the process)`.
- If absences do not contribute (every assigned regular employee is WORKING) and the deficit is > 0, emit only `INFEASIBLE_REQUIREMENT` for that process-date; do **not** also emit `NO_COVERAGE`/`BELOW_MINIMUM`.
- If absences also contribute (at least one assigned regular employee is not WORKING), emit the shortfall conflict (`NO_COVERAGE` if `available = 0`, else `BELOW_MINIMUM`) with every cause, and also emit `INFEASIBLE_REQUIREMENT` if the deficit > 0.
- Same `(code, scope)` is never emitted twice.

**Rollup rule.** `CROSS_BRAND_GAP` is emitted once per (date, employee) when that employee's non-working status (`WEEKLY_OFF`, `LEAVE`, `COMP_OFF`, `UNAVAILABLE`, or `NON_OPERATING` on an operating day) is listed as a cause of shortfall conflicts in two or more distinct brands on the same date. Scope: date, employeeId, podId; `brandIds` lists the affected brands; `causes` contains one `{type, employeeId}` entry. It is not emitted from a single brand.

**Conflict object shape:**
```
{
  id: string,              // deterministic, see section 13
  code: ConflictCode,
  severity: "ERROR" | "WARNING" | "INFO",
  isRollup: boolean,
  scope: { date?, processId?, brandId?, employeeId?, podId?, brandIds? },
  requirementRef: string,  // e.g. "HC-01", "SC-01"
  causes: Cause[],
  explanationKey: string,  // key in the message catalogue
  explanationParams: Record<string, string | number>,
  explanation: string,     // rendered from the catalogue; no inline strings in logic
  suggestions: Suggestion[] // filled by suggest(); [] when not requested
}
```
`explanation` is rendered by `describeConflict` from `domain/messages.ts`. Logic never concatenates English sentences.

**Unresolvable conflicts** are never hidden or auto-dismissed. They stay listed as ERROR with at least one `MANUAL_ESCALATION` suggestion that states what the manager must decide.

---

## 8. Generation algorithm (deterministic, no randomness)

Inputs: month, mode, window (optional), all configuration, approved inputs, existing roster (if any).
Month is `YYYY-MM`. All dates are calendar dates in that month only.

**Modes**
- `FULL` — rebuild every entry in the month. INPUT_LOCKED entries are re-derived (never chosen); all GENERATED and MANUAL entries are discarded. The UI warns before this mode when manual entries exist.
- `PRESERVE_MANUAL` — keep INPUT_LOCKED and MANUAL entries; rebuild every other entry from scratch.
- `REPAIR_WINDOW` — only entries inside the given date window (and optional employee set) that are INPUT_LOCKED are left as derived; entries outside the window keep their current status and origin. Inside the window, MANUAL entries are kept, and every other entry is rebuilt. Required: non-empty window inside the month.

**Steps**
1. **Requirements.** Compute the effective requirement for every active process and date (section 3).
2. **Locked entries.** Derive rows 1–3 and 5–6 of section 4 (leave, comp-off, unavailability, calendar-derived holiday/non-operating) for every active employee and date. Row 4 (cover-only employee) is applied after covers are placed.
3. **Fixed offs.** For `FIXED_DAYS` employees with at least one own regular process, place `WEEKLY_OFF` (row 7) on their fixed weekdays on dates not already locked (rows 1–6).
4. **Kept MANUAL entries and covers** (modes `PRESERVE_MANUAL`, `REPAIR_WINDOW`): kept manual entries are treated as fixed for this run. They count in feasibility checks (8.2) and rest-day counts (8.4), are never changed, and no new off or cover is placed on them. Kept manual covers stay and count toward obligations. In `REPAIR_WINDOW`, entries outside the window keep their current status and origin and are counted as fixed the same way.
5. **Flexible offs** (sections 8.1–8.4) for employees and dates not fixed by step 4. Covers attached here are `origin = GENERATED`.
6. **Fill.** Every remaining unlocked, unset (employee, date) becomes `WORKING` (row 10) with origin `GENERATED`. Every date locked by rows 1–3 or 5–6 and every generated or kept entry keeps its status and origin.
7. **Validate** the whole roster with the single shared validator.
8. **Repair loop** (bounded by `maxRepairIterations`): while an ERROR `WEEKLY_OFF_QUOTA_VIOLATION` exists and an iteration remains, try to resolve it by moving another flexible employee's `GENERATED` off in the same process to a different feasible date (same rules as 8.2–8.3, without changing preferred-day ranking for the moved employee beyond feasibility). Apply the first move (ordered by employee code, then id) that reduces the total number of ERRORs; stop when no move improves. If a cover was attached only for that off, remove it. Stop at the limit.
9. **Final validation** and **output:** roster entries, cover assignments, coverage matrix, conflicts with suggestions, and a generation summary.

### 8.1 Ordering of flexible employees (most constrained first)
Flexible = policy `FLEXIBLE` with quota > 0. Sort by: (a) fewest slack-feasible candidate days in the month, ascending; (b) members of `SINGLE_RESOURCE` brands first; (c) employee code ascending; (d) id ascending. Ordering is stable, so identical inputs give identical output.

### 8.2 Feasibility of a candidate off day
A date is *slack-feasible* if:
- the employee holds **no cover assignment** on that date (any origin), because removing them would silently break that cover; (A-02)
- every active operating regular process the employee serves would still have `available ≥ required` with that employee off, **assuming all not-yet-placed flexible employees are WORKING** and the current planned statuses of placed employees;
- the employee has no locked status (`LEAVE`, `COMP_OFF`, `UNAVAILABLE`) and the day is not already `WEEKLY_OFF` or non-operating for them.

Because every placement is checked against the current plan, flexible offs never create a coverage gap by themselves.

### 8.3 Choosing among feasible days
Rank slack-feasible candidate dates by: (1) preferred weekday first (SC-01); (2) lowest team-wide count of offs already on that date (SC-02); (3) highest remaining slack after the off (sum over the employee's operating processes of `available − required − 1`); (4) earliest date.

If no slack-feasible day exists, try **backup-coverable** days: dates where at least one backup candidate exists (section 11) and adding a cover makes the day feasible. If `generatorUsesBackupCover` is false, this step is skipped. Coverable days are ranked by the same 4 keys, and the best backup candidate is chosen by the section 11 ranking.

If neither works, no off is placed and a `WEEKLY_OFF_QUOTA_VIOLATION` ERROR is raised with the reason (no feasible day, or no backup candidate).

### 8.4 Weekly rest quota (HC-03)
- A **week segment** is the part of a calendar week (weeks start on `weekStartsOn`) that falls inside the month. Days of the same week in another month are ignored. (A-17)
- Required rest days = quota for a full 7-day segment; for a partial segment: `floor(quota × segmentDays ÷ 7)`.
- Quota = the employee's own `weeklyOffsPerWeek` if set, else the `defaultWeeklyOffsPerWeek` setting. Quota 0 means no requirement.
- **Rest days already present** in the segment: `WEEKLY_OFF`, `LEAVE`, `COMP_OFF`, `UNAVAILABLE`, and `NON_OPERATING` (only if `nonOperatingWeekdaysCountTowardWeeklyOff` is true). `PUBLIC_HOLIDAY` never counts. Each date counts once.
- Flexible shortfall = required − rest days already present (never negative).
- Quota does not apply to `FIXED_DAYS` employees (HC-04).

---

## 9. Manual edits

- A manual edit is one request that changes one or more entries (`WORKING` ↔ `WEEKLY_OFF`) or adds/removes cover assignments.
- Entry edit allowed only when the current status is `WORKING` or `WEEKLY_OFF` and origin is not `INPUT_LOCKED`. Otherwise the whole request is rejected with 422 `LOCKED_ENTRY` and nothing is saved.
- Cover add: any active employee with an assignment (regular or backup-only) to a process of the same ProcessType; `allocationPercent` 1–100, default `defaultCoverAllocationPercent`. The server does not refuse a cover that breaks HC-05; it saves and flags `OVERLAPPING_ASSIGNMENT`. (The suggestion engine dry-runs HC-05 before proposing one.)
- A cover add/remove on a backup-only employee changes that employee's day status via section 4 row 4.
- Cover remove: only for the given roster, process, employee and date.
- The server applies the edit in memory, re-validates **only the affected employees, processes and dates**, and returns the **delta**: `{ added: Conflict[], removed: Conflict[], unchangedCount }` plus the changed entries. Incremental validation must equal full validation restricted to those scopes.
- The edit is saved even if it creates conflicts (the manager may be mid-plan); the conflicts are flagged immediately. Publishing is the gate.
- Saving an edit marks the roster `DRAFT` (if it was `PUBLISHED`), increments `revision`, and writes one audit entry per request.
- Two roster mutations cannot interleave: every mutation checks `expectedRevision` and runs in a transaction that increments it.

---

## 10. Changes after generation and impact analysis

**Change types** (each can be previewed without saving through `POST /api/v1/impact-preview`):

| Type | Effect on state |
|---|---|
| `LEAVE_ADD`, `LEAVE_UPDATE`, `LEAVE_REMOVE` | leave record |
| `COMP_OFF_ADD`, `COMP_OFF_UPDATE`, `COMP_OFF_REMOVE` | comp-off record |
| `UNAVAILABILITY_ADD`, `UNAVAILABILITY_REMOVE` | unavailability record |
| `EMPLOYEE_DEACTIVATE` | employee `is_active = false` (plus removal of their entries and covers, see below) |
| `ASSIGNMENT_ADD`, `ASSIGNMENT_UPDATE`, `ASSIGNMENT_REMOVE` | assignment record |
| `REQUIREMENT_OVERRIDE_ADD`, `REQUIREMENT_OVERRIDE_REMOVE` | requirement override |
| `CALENDAR_PROFILE_UPDATE` | profile holiday behaviour and/or weekday flags |
| `HOLIDAY_ADD`, `HOLIDAY_REMOVE` | holiday record |

`POST /impact-preview` body: `{ month: "YYYY-MM", change: { type, payload } }` where `payload` is the same shape as the matching create/update request body. For `*_UPDATE` and `*_REMOVE` preview types, `payload` also carries the existing record `id`; `HOLIDAY_REMOVE` carries `date`; `EMPLOYEE_DEACTIVATE` carries `employeeId`. Preview builds the hypothetical state in memory, validates baseline and hypothetical, and returns the impact report. It writes nothing, including no audit entry.

**Impact report** = `{ added: Conflict[], removed: Conflict[], unchangedCount: number, perBrandVerdicts: { brandId, brandName, verdict, reasons: { processId, date, before, after }[] }[], crossBrand: { date, employeeId, brandIds }[] }`.

Brand verdict compares baseline and hypothetical coverage for that brand's active processes across the roster month:
- `BREACHED` — at least one new shortfall (`NO_COVERAGE` or `BELOW_MINIMUM` conflict not present in baseline, counting shortfalls for dates the process starts operating too);
- `DEGRADED` — no new shortfall, but at least one (process, date) goes from `COVERED` to `AT_MINIMUM`, or a process newly starts operating on a date and is `AT_MINIMUM`;
- `MAINTAINED` — everything else (including a process that was already `AT_MINIMUM` and stays `AT_MINIMUM`). (A-06)

A brand not affected by the change has verdict `MAINTAINED` and empty `reasons` (the UI may hide it).

**When an input or configuration change is saved** (through the normal CRUD endpoints; covers leaves, comp-offs, unavailability, holidays, assignments, employee deactivation, processes, brands, process types, calendar profiles, requirement overrides and settings):
1. Affected INPUT_LOCKED entries are recomputed for every existing roster month the change touches.
2. The whole touched roster is validated.
3. An impact report is returned in the response as `impact: { month, impact }[]` for touched months (empty array when no roster is touched).
4. A `PUBLISHED` roster in a touched month reverts to `DRAFT` with `revision + 1`.
5. A change with no affected roster date returns an empty report and touches no roster status or revision. (A-05)
6. If `autoRepairOnInputChange` is true, a `REPAIR_WINDOW` run follows automatically for the affected dates of each touched month; otherwise repair is manager-triggered.

**Touched month definition:** a month is touched when at least one existing roster entry, requirement or cover in it can differ between baseline and hypothetical state. Name-only edits (pod, brand, process type, process, calendar or employee name/code/notes) touch no roster. Settings changes that affect scheduling (everything except `timezone` and `suggestionsPerConflict`) re-evaluate every existing roster month.

**Audit rule:** a saved change writes one audit entry per touched roster. A save that touches no roster writes no audit row.

**Employee deactivation (A-09):**
- An employee who is the active lead of an active pod cannot be deactivated until another active employee is set as that pod's lead → 409 `CONFLICT` with a clear message.
- On deactivation, the service removes that employee's `roster_entry` rows and `cover_assignment` rows from all existing rosters, recomputes validation and returns the impact report; touched `PUBLISHED` rosters revert to `DRAFT`.
- Their assignments remain in the database but are inactive for all engine purposes (HC-06). Reactivation restores participation on the next generate/repair; entries are not recreated automatically.

**Publish / unpublish:**
- `POST /rosters/{month}/publish`: full validation; if any non-rollup ERROR exists → 422 `ROSTER_NOT_PUBLISHABLE` with the conflicts; else status `PUBLISHED`, `published_at` set, `revision + 1`, audit entry.
- `POST /rosters/{month}/unpublish`: `PUBLISHED` → `DRAFT`, `published_at` cleared, `revision + 1`, audit entry. Allowed without validation.

---

## 11. Suggestions (resolution help)

For each ERROR conflict, `suggest(conflict, roster, config)` returns up to `suggestionsPerConflict` options. Every option is **dry-run validated** and reports `{ added: n, removed: m, unchanged: k }` conflict deltas (counts of ERROR and WARNING separately as `{ errors, warnings }`).

| Type | Meaning |
|---|---|
| `BACKUP_COVER` | Add a cover assignment on the date. |
| `SHIFT_WEEKLY_OFF` | Move a co-assigned employee's flexible `GENERATED` off to another feasible date. |
| `ADD_ASSIGNMENT` | Add a regular assignment (for `INFEASIBLE_REQUIREMENT` / `UNSTAFFED_PROCESS`). |
| `MANUAL_ESCALATION` | No automatic fix exists; states what the manager must decide. |

**Backup candidate pool (A-01, A-18):** active employees (not the employee already counted as available for that process on that date) who hold any assignment (regular or backup-only) to a process of the **same ProcessType**, and who on that date:
- have no locked absence (`LEAVE`, `COMP_OFF`, `UNAVAILABLE`);
- are either (a) `WORKING` (regular employees), or (b) a backup-only employee whose status is `NON_OPERATING` or `PUBLIC_HOLIDAY` (a cover will make them `WORKING`);
- pass HC-05 using `defaultCoverAllocationPercent` for the cover (sum of overlapping obligations + default allocation ≤ 100). For backup-only employees with no obligations this always passes;
- are active, and the process is active and operating on the date with required staff > 0.

**Ranking (deterministic):** fewest resulting non-rollup ERRORs → SC-03 (same pod as the conflict's pod first, then same brand as the process's brand) → SC-02 (lightest cover load for that employee in that week segment) → SC-04 (fewest changed entries) → employee code → id. For `SHIFT_WEEKLY_OFF`, rank by fewest resulting non-rollup ERRORs → moved employee code → employee id.

For `ADD_ASSIGNMENT`: same candidate pool and HC-05 check; creates a regular assignment (`isBackupOnly = false`) with `allocationPercent = defaultCoverAllocationPercent`. Candidate ordering as for `BACKUP_COVER`; for `UNSTAFFED_PROCESS` the date scope is the first date of the month used for the check, and the descriptor adds the assignment (valid for the whole month).

Each suggestion contains a ready-to-submit request descriptor:
```
{ type, summaryKey, summaryParams, request: { method, path, body } }
```
Applying a suggestion means sending that request through the normal API; normal validation applies. `MANUAL_ESCALATION` has `request: null`, no `delta`, and a `summaryKey` explaining the decision needed.

---

## 12. Derived brand resource model

Computed, never stored: count distinct active regular (non-backup-only) employees assigned across the brand's active processes.
- `0` → `UNSTAFFED`; `1` → `SINGLE_RESOURCE`; `≥ 2` → `MULTI_RESOURCE`.

Same rules apply to every brand. The model only changes (a) the ordering heuristic in 8.1, (b) the risk badge in the UI, (c) which verdicts and suggestions are most likely to appear. It never changes validation rules.

---

## 13. Determinism and ordering

- No randomness, no time-dependent logic (except "today" for display, from the `timezone` setting).
- All sorts end with employee code, then id unless a rule gives an explicit tie-break order.
- Dates are calendar dates (no time-of-day, no timezone arithmetic). Date strings are `YYYY-MM-DD`. Month keys are `YYYY-MM`.
- **Conflict ids are canonical strings, not hashes:** `code|date|processId|brandId|employeeId|podId|requirementRef|causeEmployeeIds(ascending, comma-separated)|causeTypes(ascending, comma-separated)` with `-` for every absent part. Example: `BELOW_MINIMUM|2026-12-16|proc_123|-|-|-|HC-01|emp_7|WEEKLY_OFF`. For `CROSS_BRAND_GAP`, `brandIds` are sorted and joined with `,` in the `brandId` slot. Ids are stable across runs and readable in tests.
- Day status resolution, requirement resolution and coverage use pure functions with no I/O.
- Week start comes from `weekStartsOn` (ISO 1–7).
- Validation of a whole month is independent of the order in which employees or processes are listed in the input: inputs are normalised to a canonical order (by id) before evaluation; output order is canonical: conflicts by (severity ERROR>WARNING>INFO, date, processId, employeeId, code, id); entries by (date, employee code, employee id); covers by (date, process id, employee code, employee id).

---

## 14. Settings (stored in the database)

| Key | Type | Default (seed) | Purpose |
|---|---|---|---|
| `weekStartsOn` | integer 1–7 | `1` | Weekday on which a week begins (ISO). |
| `timezone` | IANA zone string | `"Asia/Kolkata"` | Used only to decide what "today" is for display. |
| `defaultWeeklyOffsPerWeek` | integer 0–7 | `1` | Quota used when an employee has no own value. |
| `nonOperatingWeekdaysCountTowardWeeklyOff` | boolean | `true` | Whether `NON_OPERATING` days satisfy the weekly rest quota. |
| `generatorUsesBackupCover` | boolean | `true` | Allow the generator to attach backup cover (8.3). |
| `defaultCoverAllocationPercent` | integer 1–100 | `50` | Allocation applied to a new cover assignment and to `ADD_ASSIGNMENT`. |
| `maxRepairIterations` | integer 0–1000 | `500` | Upper bound for the repair loop. |
| `suggestionsPerConflict` | integer 0–20 | `5` | Maximum suggestions returned per conflict. |
| `autoRepairOnInputChange` | boolean | `false` | Automatically run `REPAIR_WINDOW` after a saved input/config change (SHOULD feature). |

Seed values live in the seed dataset (`SEED_DATA_SPEC.md`), never in application code. Application code still needs safe built-in fallbacks for missing rows? **No** — a missing setting is a startup/config error: the engine requires all 9 keys and `SettingsService` throws `CONFIG_ERROR` if one is missing.

---

## 15. Out of scope for scheduling v1

Overnight shifts crossing midnight (A-07), shift preferences, preferred leave dates, multi-day shift patterns, comp-off accrual calculation, brand-specific holiday calendars, automated approval, seasonal demand forecasting. If a future version adds these, update this file first.

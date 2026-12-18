# SEED_DATA_SPEC.md — Sample dataset

> Dataset name: `seed-dataset` (`seed/seed-dataset.ts`). Data only — never imported by app runtime code except through the seed runner.
> Used for the deployed demo, the demo video, seed checks (TC-31) and the December 2026 walkthrough.
> All names, brands and holidays are fictional. Dates are fixed so tests and demos do not depend on "today".

---

## 1. Required shape (from the PDF and PRD A1–A7, S1–S3)

- At least 30 active employees → **34**.
- Multiple brands and pods → **15 brands, 5 pods, 4 process types**.
- ~80% of brands single-resource → **12 of 15 = 80%**; remaining 3 have 2–3 employees.
- Every brand has at least one regular employee; multi-employee brands include different processes, a shared process and a process that needs 2+ staff.
- All three calendar patterns exist; one brand has processes on different calendars.
- At least one employee assigned to two brands; both `FIXED_DAYS` and `FLEXIBLE` policies exist in one brand.
- Every process type has backup-only employees so `BACKUP_COVER` suggestions exist for the single-resource demo errors.
- All 9 settings present. No real personal data.

Expected `deriveResourceModel` result in seed: `UNSTAFFED` 0, `SINGLE_RESOURCE` 12, `MULTI_RESOURCE` 3.

---

## 2. Settings

```json
{
  "weekStartsOn": 1,
  "timezone": "Asia/Kolkata",
  "defaultWeeklyOffsPerWeek": 1,
  "nonOperatingWeekdaysCountTowardWeeklyOff": true,
  "generatorUsesBackupCover": true,
  "defaultCoverAllocationPercent": 50,
  "maxRepairIterations": 500,
  "suggestionsPerConflict": 5,
  "autoRepairOnInputChange": false
}
```

---

## 3. Reference data

### 3.1 Process types
| Name | Code (short) |
|---|---|
| Customer Support | CS |
| Abandoned Cart Conversion | ACC |
| Retention | Retention |
| Non-Delivery Report Management | NDR |

(4 rows. The UI may show the full name and the code.)

### 3.2 Calendar profiles (7 weekday flags each, ISO: 1 Mon … 7 Sun)

| Profile name | 1 | 2 | 3 | 4 | 5 | 6 | 7 | Holiday behaviour |
|---|---|---|---|---|---|---|---|---|
| Every day including holidays | true | true | true | true | true | true | true | `OPERATES` |
| Every day except holidays | true | true | true | true | true | true | true | `CLOSED` |
| Sundays and holidays off | true | true | true | true | true | true | false | `CLOSED` |

### 3.3 Shift windows
Same-day only (`start < end`), no time zone. Times are examples; configurable.
- CS: 09:00–18:00
- ACC: 10:00–19:00
- Retention: 09:00–18:00
- NDR: 11:00–20:00
- **Kaya Care NDR has no shift window** (to exercise "no window overlaps everything" in HC-05).

### 3.4 Holidays
| Date | Name |
|---|---|
| 2026-12-25 | Winter Festival |
| 2027-01-01 | New Year's Day |
| 2027-01-26 | Republic Day |

(One holiday in the demo month; two more in the next month.)

---

## 4. Brands, processes and regular assignments

Allocation rule: an employee who handles two overlapping processes takes 50% on each; single-process employees take 100%. Allocation is only used by HC-05.

### 4.1 Multi-employee brands (3)

**B1 — NovaSkin** (`MULTI_RESOURCE`)
| Process | Type | Calendar | Min staff | Shift | Regular assignees |
|---|---|---|---|---|---|
| NovaSkin Customer Support | CS | Every day including holidays | **2** | 09:00–18:00 | Aarav Sharma 100%, Meera Iyer 100% |
| NovaSkin Abandoned Cart | ACC | Every day except holidays | 1 | 10:00–19:00 | Rohan Patel 50% |

**B2 — Kaya Care** (`MULTI_RESOURCE`)
| Process | Type | Calendar | Min staff | Shift | Regular assignees |
|---|---|---|---|---|---|
| Kaya Care Customer Support | CS | Every day except holidays | 1 | 09:00–18:00 | Diya Nair 100% |
| Kaya Care Abandoned Cart | ACC | Sundays and holidays off | 1 | 10:00–19:00 | Rohan Patel 50% |
| Kaya Care NDR | NDR | Every day including holidays | 1 | none | Sana Khan 100% |

**B3 — Rootly** (`MULTI_RESOURCE`)
| Process | Type | Calendar | Min staff | Shift | Regular assignees |
|---|---|---|---|---|---|
| Rootly Customer Support | CS | Every day except holidays | 1 | 09:00–18:00 | Ishaan Verma 50% |
| Rootly Abandoned Cart | ACC | Every day except holidays | 1 | 10:00–19:00 | Ishaan Verma 50% |
| Rootly NDR | NDR | Sundays and holidays off | 1 | 11:00–20:00 | Ananya Rao 100% |

Rohan Patel is the **cross-brand employee** (NovaSkin ACC 50% + Kaya Care ACC 50%). On a day both operate, his obligations overlap with 50 + 50 = 100 (valid). Ishaan Verma handles two processes for Rootly with 50 + 50.

### 4.2 Single-resource brands (12) — one employee handles all processes

| # | Brand | Processes (type, calendar, shift) | Min staff | Sole employee | Policy / preference |
|---|---|---|---|---|---|
| B4 | Bloom & Co | CS · Always · 09:00–18:00; ACC · Always · 10:00–19:00 | 1, 1 | Nisha Kulkarni 50% / 50% | FLEXIBLE, prefers Tue |
| B5 | PetPal | CS · Always; ACC · Always | 1, 1 | Arjun Mehta 50% / 50% | FLEXIBLE, prefers Wed |
| B6 | FitFuel | CS · Always; ACC · Always | 1, 1 | Kavya Menon 50% / 50% | FLEXIBLE, prefers Thu |
| B7 | Loomly | CS · Except holidays; ACC · Except holidays | 1, 1 | Vivaan Joshi 50% / 50% | FLEXIBLE, prefers Fri |
| B8 | SpiceRoute | CS · Except holidays; ACC · Except holidays | 1, 1 | Anika Desai 50% / 50% | FLEXIBLE, prefers Mon |
| B9 | UrbanNest | CS · Sundays and holidays off; Retention · Sundays and holidays off | 1, 1 | Dev Malhotra 50% / 50% | **FIXED** Sun |
| B10 | GlowMint | CS · Sundays and holidays off; ACC · Sundays and holidays off | 1, 1 | Isha Kapoor 50% / 50% | FLEXIBLE, prefers Tue |
| B11 | PaperKite | CS · Sundays and holidays off; ACC · Sundays and holidays off | 1, 1 | Aditya Bose 50% / 50% | FLEXIBLE, prefers Wed |
| B12 | Nimbu Labs | CS · Sundays and holidays off; Retention · Sundays and holidays off | 1, 1 | Sara Fernandes 50% / 50% | FLEXIBLE, prefers Sat |
| B13 | TerraTrail | CS · Always; ACC · Except holidays (mixed) | 1, 1 | Rahul Nambiar 50% / 50% | FLEXIBLE, prefers Thu |
| B14 | CuddleCo | CS · Always; ACC · Except holidays (mixed) | 1, 1 | Tanvi Shah 50% / 50% | FLEXIBLE, prefers Fri |
| B15 | ZenWear | CS · Always; ACC · Except holidays (mixed) | 1, 1 | Yash Thakur 50% / 50% | FLEXIBLE, prefers Wed |

All single-resource processes use shift windows from section 3.3. "Always" = Every day including holidays; "Except holidays" = Every day except holidays; "Sundays and holidays off" = that profile.

Policy notes:
- FIXED employees in the seed: Dev Malhotra (Sun — UrbanNest closed Sundays) and Ananya Rao (Sun — Rootly NDR closed Sundays). Fixed offs never create a gap in the seed.
- Aarav Sharma is FLEXIBLE with preferred weekday Sunday (7). NovaSkin CS has Meera working on Sundays, so a backup cover (Sneha Reddy, same pod) keeps required staff at 2 when Aarav takes his preferred Sunday off. This avoids a fixed-off gap in the baseline.
- All other regular employees are FLEXIBLE with the preferred weekday shown, quota not set (uses default 1).
- One flexible employee has an explicit quota: Diya Nair `weekly_offs_per_week = 2`.

### 4.3 Requirement overrides (4)

| Process | Scope | Key | operates | minStaff | Reason |
|---|---|---|---|---|---|
| Kaya Care NDR | WEEKDAY | weekday 6 (Saturday) | false | — | NDR closed on Saturdays |
| Kaya Care ACC | DATE | 2026-12-25 | true | 1 | Year-end sale day |
| GlowMint CS | DATE | 2026-12-31 | — | 2 | Year-end support (infeasible with one employee → INFEASIBLE_REQUIREMENT) |
| Rootly ACC | DATE | 2026-12-24 | false | — | Office closed on Christmas Eve |

Override effects to expect:
- Kaya Care NDR does not operate on Saturdays → Sana Khan gets `NON_OPERATING` on Saturdays (counts toward her weekly quota).
- Kaya Care ACC works on 2026-12-25 (holiday) → Rohan Patel works that day if scheduled.
- Rootly ACC does not operate on 2026-12-24.
- GlowMint CS requires 2 on 2026-12-31 while only Isha Kapoor is assigned → `INFEASIBLE_REQUIREMENT` on that date.

---

## 5. Pods and employees

### 5.1 Pods (5) with active leads
| Pod | Lead (also has a regular assignment) |
|---|---|
| Pod Alpha | Aarav Sharma |
| Pod Bravo | Nisha Kulkarni |
| Pod Charlie | Kavya Menon |
| Pod Delta | Rohan Patel |
| Pod Echo | Ishaan Verma |

Every employee belongs to exactly one pod. Distribute employees so the pods hold 7, 7, 7, 7, 6 employees. Leads hold a regular assignment (no special scheduling rule).

### 5.2 Employee roster (34)

**Regular employees (19 distinct)** — from section 4:
Aarav Sharma, Meera Iyer, Rohan Patel, Diya Nair, Sana Khan, Ishaan Verma, Ananya Rao, Nisha Kulkarni, Arjun Mehta, Kavya Menon, Vivaan Joshi, Anika Desai, Dev Malhotra, Isha Kapoor, Aditya Bose, Sara Fernandes, Rahul Nambiar, Tanvi Shah, Yash Thakur.

Employee codes `EMP-001` … `EMP-034`, unique, stable, assigned in the order listed here (regular first, then backup-only, then unassigned). `full_name` as shown.

**Backup-only employees (12)** — `is_active = true`, one pod each, 2 backup-only assignments each (`is_backup_only = true`) to processes of the matching process type. No regular assignment.

| Code | Name | Pod | Backup-only assignments (processes) |
|---|---|---|---|
| EMP-020 | Priya Sen | Pod Bravo | Bloom & Co CS; Loomly CS |
| EMP-021 | Nikhil Jain | Pod Bravo | Bloom & Co ACC; SpiceRoute ACC |
| EMP-022 | Sneha Reddy | Pod Alpha | NovaSkin CS; PetPal CS |
| EMP-023 | Manav Gupta | Pod Charlie | FitFuel CS; TerraTrail CS |
| EMP-024 | Pooja Bhatt | Pod Charlie | Kaya Care ACC; GlowMint ACC |
| EMP-025 | Karan Kohli | Pod Delta | Rootly CS; ZenWear CS |
| EMP-026 | Ritu Agarwal | Pod Delta | UrbanNest Retention; Nimbu Labs Retention |
| EMP-027 | Sameer Ali | Pod Echo | Kaya Care NDR; Rootly NDR |
| EMP-028 | Nandini Rao | Pod Echo | Kaya Care NDR; Rootly NDR |
| EMP-029 | Om Prakash | Pod Alpha | Loomly ACC; CuddleCo ACC |
| EMP-030 | Bhavna Shah | Pod Bravo | Kaya Care CS; PaperKite CS |
| EMP-031 | Vikram Sethi | Pod Charlie | GlowMint CS; UrbanNest CS |

All backup-only assignments have `allocation_percent = 100` (ignored by HC-05 and coverage; they only create eligibility).

Expected backup coverage for the demo errors:
- Bloom & Co CS (Nisha absent): Priya Sen (EMP-020, Pod Bravo, same pod) first; then Sneha Reddy, Bhavna Shah, Vikram Sethi, etc.
- Bloom & Co ACC (Nisha absent): Nikhil Jain (EMP-021, Pod Bravo, same pod) first.
- NovaSkin CS (needs 2, Aarav absent, Meera working): Sneha Reddy, Bhavna Shah, Vikram Sethi, Priya Sen (same-pod for NovaSkin? NovaSkin members are in Pod Alpha → Sneha Reddy is Pod Alpha → first).
- Kaya Care NDR (Sana absent): Sameer Ali / Nandini Rao (Pod Echo; same pod as Sana).

**Unassigned employees (3)** — active, no assignments. They show `NON_OPERATING` all month and never count anywhere. Use them only to show the "no obligations" state.
| Code | Name | Pod |
|---|---|---|
| EMP-032 | Neha Pillai | Pod Alpha |
| EMP-033 | Farhan Qureshi | Pod Delta |
| EMP-034 | Riya Chatterjee | Pod Echo |

### 5.3 Pod membership (final; 7 + 7 + 7 + 7 + 6 = 34)

| Pod | Lead | Regular employees | Backup-only employees | Unassigned | Size |
|---|---|---|---|---|---|
| Pod Alpha | Aarav Sharma | Aarav Sharma, Meera Iyer, Ananya Rao, Diya Nair | Sneha Reddy, Om Prakash | Neha Pillai | 7 |
| Pod Bravo | Nisha Kulkarni | Nisha Kulkarni, Arjun Mehta, Vivaan Joshi, Anika Desai | Priya Sen, Nikhil Jain, Bhavna Shah | — | 7 |
| Pod Charlie | Kavya Menon | Kavya Menon, Dev Malhotra, Isha Kapoor, Aditya Bose | Manav Gupta, Pooja Bhatt, Vikram Sethi | — | 7 |
| Pod Delta | Rohan Patel | Rohan Patel, Sara Fernandes, Rahul Nambiar, Tanvi Shah | Karan Kohli, Ritu Agarwal | Farhan Qureshi | 7 |
| Pod Echo | Ishaan Verma | Ishaan Verma, Sana Khan, Yash Thakur | Sameer Ali, Nandini Rao | Riya Chatterjee | 6 |

This table is the single source for pod membership; it matches the backup-only table in section 5.2 and the unassigned table above.

---

## 6. Availability inputs for December 2026

These create a useful conflict baseline for the demo. Only APPROVED records affect the roster.

### 6.1 Leaves (10 records: 5 approved, 3 requested, 1 rejected, 1 cancelled)
| Employee | From | To | Status | Reason (fictional) | Expected effect |
|---|---|---|---|---|---|
| Nisha Kulkarni | 2026-12-10 | 2026-12-10 | APPROVED | Family function | `NO_COVERAGE` on Bloom & Co CS and ACC on 10 Dec (2 ERRORs, with backup suggestions) |
| Aarav Sharma | 2026-12-15 | 2026-12-15 | APPROVED | Medical leave | `BELOW_MINIMUM` on NovaSkin CS on 15 Dec (1 of 2 available; ERROR with backup suggestion) |
| Dev Malhotra | 2026-12-06 | 2026-12-06 | APPROVED | Personal work | No effect (UrbanNest closed on Sunday) |
| Ananya Rao | 2026-12-13 | 2026-12-13 | APPROVED | Personal work | No effect (Rootly NDR closed on Sunday) |
| Isha Kapoor | 2026-12-25 | 2026-12-25 | APPROVED | Festival | No effect (GlowMint closed on holiday) |
| Sana Khan | 2026-12-17 | 2026-12-17 | REQUESTED | Family event | Ignored by the roster; approving would create a gap on 17 Dec (demo option) |
| Priya Sen | 2026-12-18 | 2026-12-18 | REQUESTED | Exam | Ignored; she has no regular process, so approving has no roster effect |
| Meera Iyer | 2026-12-22 | 2026-12-23 | REQUESTED | Travel | Ignored; usable for an approve/preview demo |
| Vivaan Joshi | 2026-12-28 | 2026-12-28 | REJECTED | — | Ignored |
| Tanvi Shah | 2026-12-29 | 2026-12-29 | CANCELLED | — | Ignored |

Do not add other leaves. Approved leaves must be exactly the five listed here.

### 6.2 Comp-offs (3)
| Employee | Date | Status | Expected effect |
|---|---|---|---|
| Ananya Rao | 2026-12-06 | APPROVED | No effect (Rootly NDR closed Sunday) |
| Isha Kapoor | 2026-12-20 | APPROVED | No effect (GlowMint closed Sunday) |
| Rohan Patel | 2026-12-22 | REQUESTED | Ignored |

### 6.3 Unavailability (2)
| Employee | Date | Reason | Expected effect |
|---|---|---|---|
| Sana Khan | 2026-12-18 | Unwell | `NO_COVERAGE` on Kaya Care NDR on 18 Dec (ERROR with backup suggestion). 18 Dec is a Friday; Kaya NDR is closed on Saturdays by override, so a Saturday would have no effect. |
| Dev Malhotra | 2026-12-20 | Travel | No effect (UrbanNest closed Sunday) |

---

## 7. Expected state after `generate` for December 2026 (mode FULL)

The seed check test (TC-31) and the demo script rely on this baseline. Exact ids and wording may differ; counts and codes must match.

- Roster exists for `2026-12`: status `DRAFT`, revision 1, entries = 34 × 31 = 1054.
- **ERROR conflicts (5):**
  1. `NO_COVERAGE` Bloom & Co CS · 2026-12-10 · cause LEAVE (Nisha Kulkarni). Suggestions include `BACKUP_COVER` (Priya Sen first).
  2. `NO_COVERAGE` Bloom & Co ACC · 2026-12-10 · cause LEAVE (Nisha Kulkarni). Suggestions include `BACKUP_COVER` (Nikhil Jain first).
  3. `BELOW_MINIMUM` NovaSkin CS · 2026-12-15 · cause LEAVE (Aarav Sharma), available 1 of 2. Suggestions include `BACKUP_COVER` (Sneha Reddy first).
  4. `NO_COVERAGE` Kaya Care NDR · 2026-12-18 · cause UNAVAILABLE (Sana Khan). Suggestions include `BACKUP_COVER` (Sameer Ali first).
  5. `INFEASIBLE_REQUIREMENT` GlowMint CS · 2026-12-31 · required 2, assigned 1, no absence cause. Suggestion `ADD_ASSIGNMENT` or `MANUAL_ESCALATION`.
- **No** cross-brand gap in the baseline (Rohan's absences are not seeded).
- **No** `WEEKLY_OFF_QUOTA_VIOLATION`, `UNSTAFFED_PROCESS` or `OVERLAPPING_ASSIGNMENT` in the baseline.
- **INFO:** one `SINGLE_POINT_OF_FAILURE` per single-resource brand = 12.
- **WARNING:** 0 or more `PREFERENCE_VIOLATED` (at most a few; the generator should honour preferred weekdays where feasible). The test asserts the count is ≤ 5 and that no ERROR code other than the five above exists.
- Sunday offs present: Aarav (flexible, preferred Sunday) on Sundays with backup cover; Dev and Ananya have locked `NON_OPERATING` on Sundays because UrbanNest and Rootly NDR are closed. Their fixed Sunday off never creates a gap.
- **Covers:** the baseline can contain GENERATED cover assignments. Sole employees on 7-day processes have no slack-feasible off day, so the generator attaches backup covers (section 8.3) to make their flexible weekly offs feasible. This is expected. The test asserts that no ERROR other than the five listed exists, not that covers are zero.
- Kaya Care ACC operates on 25 Dec (override) and Rohan is scheduled working on 25 Dec unless leave; verify in the test.

If the generator produces different conflicts on the seed, fix the generator or the seed — do not weaken this baseline without updating this file.

### 7.1 Demo change walkthrough (for the video and E2E)
1. Open December 2026 roster after generate → 5 errors, 12 info.
2. Open Bloom & Co CS conflict on 10 Dec → explanation, cause, suggestion. Apply `BACKUP_COVER` for Priya Sen (50%). Conflict disappears.
3. Change lab → add APPROVED leave for Diya Nair (Kaya Care CS, sole holder for CS) on 2026-12-16 → preview shows Kaya Care `BREACHED` on 16 Dec CS (and NDR stays fine) → save → roster DRAFT, conflict appears → apply backup suggestion (or undo).
4. Multi-employee check ("one of three employees unavailable"): in Configure, add a new active employee to Pod Alpha with a 50% regular assignment to NovaSkin CS. NovaSkin CS now has 3 available against 2 required (`COVERED`). In Change lab, add unavailability for Meera Iyer on 2026-12-17 → preview shows NovaSkin `DEGRADED` (2 of 2 available on 17 Dec, no shortfall) → save. Without the extra employee the same change gives `BREACHED` (1 of 2). A change for a backup-only employee or on a non-operating day gives `MAINTAINED`.
5. Add a new brand/rule through Configure and regenerate (E2E-05).
6. Publish attempt with errors → blocked; after applying backups and resolving GlowMint (add assignment or MANUAL_ESCALATION note) → publish.

---

## 8. Dataset checks (TC-31) — automated

The seed test must assert:
1. 34 active employees; 5 pods, each with an active lead; every employee has a pod.
2. 4 active process types, 15 active brands (only 15), 3 calendar profiles with 7 day rows each.
3. Single-resource brands = 12 (80%); multi-employee brands = 3; NovaSkin 3 distinct regular employees, Kaya Care 3, Rootly 2.
4. Every brand has at least one active regular assignment; at least one brand has two employees on the same process (NovaSkin CS); at least one process has min staff ≥ 2 (NovaSkin CS); Rohan Patel is regular on two brands.
5. All three calendar patterns used; NovaSkin has two processes with different calendars; Kaya Care has three.
6. All 4 process types have at least one backup-only employee; Bloom & Co CS has a backup candidate in the same pod.
7. 5 approved leaves (2 causing gaps, 3 harmless), 3 requested, 1 rejected, 1 cancelled; 2 approved comp-offs, 1 requested; 2 unavailability rows.
8. 4 requirement overrides (3 DATE, 1 WEEKDAY) with valid scope fields.
9. All 9 settings present with correct types and values from section 2.
10. Holidays: 2026-12-25, 2027-01-01, 2027-01-26.
11. Generate FULL for 2026-12 produces the baseline in section 7 (conflict codes/counts, 1054 entries). The roster row is created as DRAFT, revision 1 by the roster service (Phase 4).

Keep the dataset file readable: one exported object/const per entity list (pods, employees, brands, processTypes, processes, calendarProfiles, overrides, assignments, holidays, leaves, compOffs, unavailability, settings). Ids may be deterministic strings like `brand-novaskin`, `emp-001`, `proc-novaskin-cs` to make tests readable; the database uses strings (UUID format not required for seed ids, Prisma `cuid()`/`uuid()` for new rows).

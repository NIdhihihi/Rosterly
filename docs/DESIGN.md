# DESIGN.md — Smart Roster Management System

> Owns: UI design, screens, interaction, visual tokens, accessibility.
> Rules come from `DOMAIN_RULES.md`. API from `ARCHITECTURE.md` section 7. This file does not redefine scheduling.
> Built with Next.js App Router, React Server Components where possible, Tailwind with the tokens below.

---

## 1. Design goals

1. **Coverage is the first thing the manager sees.** A red gap is visible in under two seconds on the dashboard and in every roster view.
2. **One read model, many views.** Company, pod, brand, process and employee views read the same coverage matrix and conflicts. A day cell shows the same status everywhere.
3. **Dense but readable.** 30+ employees × 31 days in a compact grid. Text stays at least 12 px. Status is always shown by text or icon, never by colour alone.
4. **Explain, then offer a fix.** Every conflict shows what is wrong, why (causes), and what to do (ranked suggestions).
5. **Human stays in control.** The system never silently overrides approved inputs. Edits are saved as DRAFT even with conflicts; publishing is the gate.
6. **Works at 375 px.** The roster grid scrolls sideways with a sticky name column. The day inspector becomes a bottom sheet.

---

## 2. Users, jobs and access

| User | Main job | Access in v1 |
|---|---|---|
| Operations manager | Configure, generate, resolve conflicts, publish, handle changes | All screens, all edits |
| Pod lead | Check their pod's schedule and coverage | View screens, filter by pod |
| Employee | Check own schedule | Employee view |
| Assessor | Try generation, conflicts and a change quickly | Same as manager, seeded data |

No login in v1 (ADR-005). Because anyone can edit, the app shows a permanent slim banner under the header: **"Open demo workspace. Data is fictional and anyone with the link can change it."** The banner cannot be dismissed. The reset-to-seed action is an operator command, not a UI button (see `SECURITY.md`).

---

## 3. Routes and navigation

Top bar: **Product name · Month selector · Roster status badge (`DRAFT` / `PUBLISHED` / `Not generated`, with revision) · Help link**.

Month selector: lists months that have rosters (`GET /api/v1/rosters`) and has a "Choose another month" picker (any `YYYY-MM` in range). Changing month goes to `/rosters/{month}`.

Left navigation (collapsible on mobile; bottom tab bar on small screens):

| Nav item | Route | Notes |
|---|---|---|
| Dashboard | `/` | Redirects to the current month dashboard; month comes from the `timezone` setting |
| Roster | `/rosters/[month]` | Tabs: Company · Pod · Brand · Process · Employee (query `?view=`) |
| Conflicts | `/rosters/[month]/conflicts` | Full list with filters and suggestions |
| Changes | `/rosters/[month]/changes` | Change lab (preview + save) |
| Configure | `/configure/team`, `/configure/brands`, `/configure/assignments`, `/configure/calendars`, `/configure/overrides`, `/configure/availability`, `/configure/settings` | CRUD screens |
| Design | `/design` | Dev-only component gallery (`NODE_ENV !== "production"` check or hidden link) |

Mobile bottom tabs: Roster · Conflicts · Changes · Configure · More.

---

## 4. Screens

### 4.1 Dashboard `/`

```
┌──────────────────────────────────────────────────────────────────────┐
│ Smart Roster   [Dec 2026 ▾]   DRAFT · rev 4                            │
│ Open demo workspace. Data is fictional and anyone with the link can change it. │
├──────────────┬───────────────────────────────────────────────────────┤
│ Dashboard    │  December 2026                         [Generate]      │
│ Roster       │  ┌───────────┬───────────┬───────────┬───────────┐    │
│ Conflicts    │  │ 5 ERROR   │ 1 WARNING │ 12 INFO   │ 31 days   │    │
│ Changes      │  │ block pub │ review    │ risk      │ planned   │    │
│ Configure    │  └───────────┴───────────┴───────────┴───────────┘    │
│              │  Coverage on 16 Dec (today in Asia/Kolkata)            │
│              │  Brand      Process        Need  Have  Status         │
│              │  Bloom & Co CS             1     0     GAP  ▲         │
│              │  NovaSkin   CS             2     2     AT MIN         │
│              │  Rootly     CS             1     1     COVERED        │
│              │  ...                                                  │
│              │  Conflicts that block publishing (5)            [View]│
│              │   • Bloom & Co CS · 10 Dec · NO_COVERAGE              │
│              │   • NovaSkin CS · 15 Dec · BELOW_MINIMUM              │
└──────────────┴───────────────────────────────────────────────────────┘
```

- Severity cards are buttons to the filtered conflict list.
- "Coverage on <date>" uses "today" when the viewed month is the current month. Otherwise it shows the first date of the month and a small date input to pick a day.
- No roster for the month: message "No roster for December 2026 yet", primary button **Generate roster**, secondary link "How generation works".
- The banner is always shown. No reset button.

### 4.2 Roster page `/rosters/[month]`

Header row: view tabs, filters (Pod, Brand, Process, Employee search), "Show conflicts only" toggle, legend toggle, **Export CSV** menu (roster / conflicts), **History** button (opens audit drawer), **Validate** button (re-runs full validation and shows a toast), **Publish** / **Unpublish** button.

Grid basics: rows = employees grouped by pod (collapsible), columns = days of the month. Sticky first column (name, code, mini pod label) and sticky day header (day number + weekday letter). Weekend shading only when computed data says all of an employee's processes are closed on that weekday; no hardcoded weekday styling.

Cell content: status letter/text + accessible name. Row header shows a tag when the employee has no regular assignment ("Backup only" or "No assignment").

| Status | Visual | Short text | Origin mark |
|---|---|---|---|
| WORKING | white cell, dark text | W | pencil dot if MANUAL |
| WEEKLY_OFF | diagonal hatch, amber | OFF | lock if derived (never for weekly off except fixed) / pencil if manual |
| PUBLIC_HOLIDAY | light violet | HOL | lock |
| LEAVE | blue | LV | lock |
| COMP_OFF | teal | CO | lock |
| UNAVAILABLE | red-tinted | UN | lock |
| NON_OPERATING | light gray | – | lock |

A cover on another process shows a small "+" badge on the cell. A cover held by a backup-only employee shows W with a "+" badge (origin follows the cover).

**Day inspector** (right drawer ≥ 768 px, bottom sheet < 768 px). Opens on cell click:
- Title: employee name, date, weekday.
- Current status + origin sentence, e.g. "Leave · locked from an approved leave" or "Weekly off · set by you".
- Obligations that day: process, brand, shift window, allocation, regular or cover.
- Locked day note: "This day comes from approved input or the calendar. Change it in Availability or configure a requirement override."
- Actions: **Set weekly off / Set working** (disabled with the note when not editable), **Add cover**, **Remove cover** (when a cover exists on that date).
- Add cover form: process (defaults to the inspected process; lists the employee's own processes and any active process), employee picker (search; shows employees with same ProcessType assignments first and marks backup-only employees), allocation % (default from settings), Save.
- Server response errors shown inline: 422 `LOCKED_ENTRY` → "This day is locked. Change the approved leave, comp-off or unavailability instead."; 409 revision → reload dialog.
- After success: delta summary announced and shown ("1 error removed · 0 added").

**Generate dialog** (from Dashboard or Roster):
- Month (read-only, the viewed month), Mode radio: `FULL`, `PRESERVE_MANUAL`, `REPAIR_WINDOW` (shows window From/To, optional employee multi-select).
- Warning when `FULL` and the roster has MANUAL entries or when the roster is `PUBLISHED`: "This rebuilds all non-locked days and replaces manual edits. The roster will be DRAFT."
- Buttons Cancel / Generate. While running: disabled buttons and "Building the roster and checking the rules…".
- Result dialog: counts (entries, covers, errors, warnings, info, repair iterations), top errors with links, buttons **View conflicts** and **Publish** (disabled with reason if errors exist).

**Publish**: confirm dialog explains that an input or rule change will revert the roster to DRAFT. 422 shows the blocking conflicts list. Success updates the badge to `PUBLISHED · rev N` with a toast. **Unpublish** asks for confirmation and returns to `DRAFT`.

**History drawer**: audit entries newest first (`GET /rosters/{month}/audit`): time, kind label, summary. Load more with cursor.

**Fragment deep links:** `/rosters/2026-12?view=brand&brandId=...&date=2026-12-10` opens the brand view with that date's cell focused and the inspector open (used by conflict links).

### 4.3 View: Company
The full grid described above, all pods expanded by default. Summary line: employees, days, conflicts by severity.

### 4.4 View: Pod
Grid filtered to one pod with a pod selector (default: first pod). Header shows lead name and a strip: "Employees 7 · Working 5 · Off/leave 2 · Gaps today 0". Pod lead row first with a "Lead" tag; lead has normal cells.

### 4.5 View: Brand
Two stacked parts:
1. **Daily coverage matrix** — rows = processes of the brand, columns = days. Cell shows `have/need` (e.g. `2/2`) with status icon and colour; `NOT_REQUIRED` cells show "–". Header row shows the brand-level worst status per day. A process row header shows calendar summary, minimum staff and shift.
2. **People on this brand** — rows = employees with any assignment (regular or backup-only; backup-only tagged), columns = days, same cell style.

Click a coverage cell → process-day inspector: need, available list with status, causes of shortfall, suggestions for the related conflict with Apply buttons.

### 4.6 View: Process
Process selector (filters by brand and process type). Header strip: calendar summary in words, minimum staff, shift window, and the assigned people with their allocation, policy (FIXED/FLEXIBLE) and backup-only tag. Below: coverage matrix for that process, employee rows for that process, and the conflict list filtered to the process.

### 4.7 View: Employee
Employee selector. Layout: month strip (weeks as rows, 7 columns, Monday-first only if `weekStartsOn` says so — the layout starts on the configured `weekStartsOn` day) or a list toggle. Each day shows the long status label and origin. Side panel: assignments (process, brand, allocation, backup-only), weekly-off policy and preferred days, quota status per week segment ("Required 1 · Taken 2"), approved leaves and comp-offs in the month.

### 4.8 Conflicts page `/rosters/[month]/conflicts`

```
┌──────────────────────────────────────────────────────┐
│ Conflicts   [All ▾]  ERROR 5 · WARNING 1 · INFO 12    │
│ Pod ▾  Brand ▾  Process ▾  Date ▾    [Export CSV]     │
├──────────────────────────────────────────────────────┤
│ ▲ ERROR · BELOW_MINIMUM · NovaSkin CS · 15 Dec       │
│ Need 2, available 1.                            [▾]   │
│ Causes: Aarav Sharma — Leave                          │
│ ┌ Suggestion 1 · BACKUP_COVER ───────────────────┐   │
│ │ Cover by Sneha Reddy (same pod, backup-only)   │   │
│ │ 15 Dec · 50% · removes 1 error, adds 0         │   │
│ │ [Apply]                                        │   │
│ └────────────────────────────────────────────────┘   │
│ ┌ Suggestion 2 · MANUAL_ESCALATION ──────────────┐   │
│ │ No automatic fix. Decide: ...                  │   │
│ └────────────────────────────────────────────────┘   │
└──────────────────────────────────────────────────────┘
```

- Severity chips filter the list and show counts. `CROSS_BRAND_GAP` rollups appear in a separate collapsed section "Cross-brand effects (not counted)" with a badge; they never add to the ERROR count.
- Each conflict card: code label, plain explanation from the message catalogue, scope (date, brand, process, employee), causes list, suggestions with summary, delta `{errors, warnings}` and an **Apply** button (calls the descriptor request, shows a toast, refreshes the list and grid).
- INFO list is collapsed by default on the roster page, expanded on this page.
- `COVER_NOT_REQUIRED` card has a **Remove cover** action.
- Empty state: "No conflicts for December 2026."

### 4.9 Changes page (Change lab) `/rosters/[month]/changes`

Two columns on desktop, stacked on mobile.

1. **Pick a change**: grouped select —
   - Leave: add, change, remove
   - Comp-off: add, change, remove
   - Unavailability: add, remove
   - Employee: deactivate
   - Assignment: add, update, remove
   - Requirement override: add, remove
   - Calendar profile: edit
   - Holiday: add, remove
   - Brand / Process type / Process: add, deactivate (these are saved through Configure; preview of assignment and requirement changes is here)
2. **Form** for the chosen type. It reuses the same field components and Zod schemas as Configure. Buttons: **Preview impact**, **Save change** (disabled until a preview was shown for the current form values; resets on any field change), Cancel.
3. **Result panel**:
   - Brand verdict cards: `MAINTAINED` (green, icon ✓, "Coverage kept"), `DEGRADED` (amber, icon !, "At minimum on N days"), `BREACHED` (red, icon ✕, "Gap on N days"), with `reasons`: date, process, before → after. Brands not affected are collapsed into "Other brands unchanged".
   - Conflict delta: added / removed lists and unchanged count.
   - Cross-brand block when present: "Rohan Patel's absence affects NovaSkin and Kaya Care on 16 Dec."
   - After **Save change**: banner "Saved. Roster reverted to DRAFT (rev 5). 1 error added." with a link to Conflicts. When `autoRepairOnInputChange` is on, the banner also says "Auto-repair ran: X moved, Y left."

Preview calls `POST /api/v1/impact-preview` and writes nothing. Save calls the matching CRUD endpoint (or roster endpoint for none) and shows the returned `impact`.

### 4.10 Configure screens

All lists: table with search, sort, pagination (cursor), "New" button, row actions (Edit, Deactivate / Delete). Forms are drawers on desktop, full-page sheets on mobile.

- **Team** `/configure/team`: pods (name, lead selector, active) and employees table (code, name, pod, policy, fixed/preferred days, quota, active, badges "Backup only"/"No assignment" from assignments count). Employee form: full name, code, pod, active, policy radio (Fixed days / Flexible), weekday multi-selects (disabled when not relevant), weekly quota (blank = default). Deactivating asks for confirmation and explains that roster entries for this employee will be removed and rosters become DRAFT. Lead-in-use error shown inline.
- **Brands and processes** `/configure/brands`: brand cards/list with processes. Process form: brand, process type, name, calendar profile, min staff, shift start/end (optional, both or none), active. Process types managed in a small section (name, active). Delete only offered when unreferenced.
- **Assignments** `/configure/assignments`: table (employee, process, brand, allocation %, backup-only), filters by brand/pod, add/edit/remove. The form shows a live hint when the employee's overlapping allocations exceed 100% (informational; server stays source of truth).
- **Calendars** `/configure/calendars`: calendar profiles with a 7-day toggle row (labels from weekday names), holiday behaviour selector, and a computed sentence (e.g. "Runs every day, closed on public holidays"). Holidays table: add date + name, delete. Changing a calendar proposes re-checking rosters; after save the impact banner shows.
- **Overrides** `/configure/overrides`: per-process list; add form: process, scope (DATE/WEEKDAY), date or weekday, operates (Unchanged / Yes / No), min staff (optional), reason.
- **Availability** `/configure/availability`: tabs Leaves, Comp-offs, Unavailability.
  - Leave form: employee, from, to, status (default REQUESTED), reason; buttons **Preview impact**, Save. Only `APPROVED` rows show the tag "Affects roster". Status change (approve/reject/cancel) is a row action with impact preview before approve.
  - Comp-off form: employee, date, status, reason. Unavailability: employee, date, reason.
- **Settings** `/configure/settings`: one form with the 9 keys, human labels and help text: "Week starts on" (select weekday), "Timezone", "Default weekly offs per week", "Non-operating days count as weekly off" (toggle), "Generator may add backup cover" (toggle), "Default cover allocation %", "Maximum repair iterations", "Suggestions per conflict", "Auto-repair after saved changes" (toggle). Save returns impact info when scheduling settings changed.

Common form behaviour:
- Labels above inputs, hints below, inline error text linked with `aria-describedby`, error summary at top (focus moves to it) on failed submit.
- Save waits for the server; loading state on the button; toast on success (including "December 2026 returned to DRAFT" when applicable).
- Unsaved-changes guard on navigation.
- Duplicate/constraint errors from the server are shown on the related field.

---

## 5. Key flows

### 5.1 First visit (assessor)
Dashboard opens on the current month (December 2026 in the demo). If no roster exists, a "Try this" card lists 4 steps: Generate → open a conflict → add leave for a single-resource employee → apply a backup suggestion. The card can be dismissed. No tour library.

### 5.2 Generate → review → publish
Select month → Generate → choose mode → result dialog → View conflicts → apply suggestions → Publish. While errors exist the Publish button is disabled with tooltip "5 errors block publishing" and an aria-description.

### 5.3 Manual edit
Cell → inspector → toggle → delta toast and conflict panel updates in place. If the edit adds an error, the Publish button disables and the conflict list updates.

### 5.4 Change handling (F1–F4)
Changes → Leave → pick employee, dates, status APPROVED → Preview impact → verdict card and delta → Save change → banner (DRAFT, revision) → conflict appears → open suggestion → Apply → resolve → Publish.

### 5.5 Error and edge states
- Loading: skeleton rows in tables and grids; buttons show a spinner and are disabled.
- Empty: no roster, no conflicts, no filter results ("Clear filters"), no audit entries.
- 409 stale revision: modal "This roster changed in another tab or request. Reload to see the latest state." with a Reload button.
- 422 publish: dialog with the blocking conflict list and links.
- 422 locked entry: inline message in inspector.
- 429: banner with "Too many requests. Try again in N seconds." (uses `Retry-After`).
- 500: banner with request id and a Retry button.
- Network failure: inline alert, form values kept.

---

## 6. Visual tokens

Light theme only. Tokens are CSS variables in `globals.css` and mapped in the Tailwind theme.

| Token | Value | Use |
|---|---|---|
| `--bg` | `#F7F8FA` | page background |
| `--surface` | `#FFFFFF` | cards, tables |
| `--border` | `#D9DEE7` | dividers, grid lines |
| `--text` | `#1B2430` | body text |
| `--text-muted` | `#5A6577` | secondary text |
| `--primary` | `#1F5AE0` | primary buttons, focus ring |
| `--primary-hover` | `#1848B8` | hover |
| `--error` / `--error-bg` | `#B42318` / `#FDECEA` | ERROR, GAP |
| `--warn` / `--warn-bg` | `#8A5A00` / `#FFF4D6` | WARNING, AT_MINIMUM |
| `--ok` / `--ok-bg` | `#17663A` / `#E7F5EC` | COVERED, MAINTAINED |
| `--info` / `--info-bg` | `#1D5FA8` / `#E8F1FB` | INFO, LEAVE |

Status cell colours (text on background; text contrast ≥ 4.5:1):
- WORKING: `#1B2430` on `#FFFFFF`
- WEEKLY_OFF: `#5A4200` on `#F3E7C8` with a diagonal hatch pattern
- PUBLIC_HOLIDAY: `#4B2E83` on `#EDE7F8`
- LEAVE: `#174B8A` on `#E3EEFB`
- COMP_OFF: `#0B5A52` on `#DFF3F0`
- UNAVAILABLE: `#8F1D14` on `#FBE4E1`
- NON_OPERATING: `#5A6577` on `#EEF0F4`

Typography: system sans stack (or Inter via `next/font`); sizes 12, 13, 14, 16, 20, 24 px; line-height 1.4. Spacing 4/8/12/16/24/32. Radius 6 px (controls), 10 px (cards). Focus ring: 2 px `--primary` with 2 px offset, never removed.

Icons: inline SVG set (status marks, lock, pencil, plus, chevrons, warning triangle, info circle, check, cross, download, history, filter). In status contexts an icon is always paired with text.

---

## 7. Component inventory (`/design` page)

Every component in default, hover, focus, disabled, loading and error states:
- Buttons (primary, secondary, ghost, danger), icon button, link.
- Inputs: text, date, month, number, time, select, multi-select (weekdays), checkbox, toggle, textarea, search.
- Form field wrapper (label, hint, error, required mark), error summary.
- Status badges: 7 day statuses, 4 coverage statuses, 3 severities, 3 verdicts.
- Tabs, segmented control, filter chips, breadcrumb.
- Card, stat card, table (sticky header, sortable), pagination, audit list.
- Roster grid cell, row header, day header, legend, mini coverage cell.
- Drawer / bottom sheet, modal dialog, confirm dialog.
- Toast, inline alert (info/warning/error/success), banner.
- Conflict card, cause list, suggestion card, delta summary, verdict card.
- Empty state, error state, skeleton, spinner, tooltip (also on keyboard focus).

Rule: components take semantic tokens, never raw colours.

---

## 8. Responsive rules

| Width | Layout |
|---|---|
| ≥ 1280 (1440 target) | full sidebar; ~20+ day columns visible; inspector as 360 px right drawer |
| 768–1279 | icon-only sidebar; grid scrolls; inspector overlays as drawer |
| < 768 (375 target) | bottom tab bar; grid scrolls inside its own container with a 140 px sticky name column; page itself never scrolls sideways; inspector is a bottom sheet; tables become stacked cards when wider than 3 columns; filters scroll horizontally |

Touch targets ≥ 44 × 44 px. The sticky column must not hide the focused cell when the browser scrolls to focus.

---

## 9. Accessibility (WCAG 2.1 AA)

- Roster grid cells are native `<button>` elements in normal tab order: Enter/Space opens the inspector, Esc closes it and returns focus to the cell. No custom `role="grid"` roving tabindex in v1 (TASK-072 decision A); the grid container scrolls sideways and keyboard focus scrolls the cell into view.
- Cell accessible name: "Riya Shah, 16 December, Weekly off, manual, marked OFF" / "…, Leave, locked, marked LV". The visible short code is included as a separate word so the accessible name contains the visible text (axe `label-content-name-mismatch` ignores parentheticals).
- Status never by colour alone: letter, icon, text label.
- Forms: visible labels, errors announced (`role="alert"`), `aria-describedby`, error summary focused on submit failure.
- Severity and verdict carry text and icons.
- Dialogs trap focus, close on Esc, return focus to the trigger.
- Contrast: body text ≥ 4.5:1, large text ≥ 3:1, boundaries ≥ 3:1.
- One `h1` per page, ordered headings, `nav`/`main` landmarks, `lang="en"`.
- Respect `prefers-reduced-motion`; no flashing content.
- 200% zoom keeps all content usable.
- Skip link to main content.

---

## 10. Copy rules

- Plain words. "Record" not "entity". "Coverage gap" not "violation exception".
- Errors say what happened and what to do: "Publish blocked. 5 errors must be fixed first."
- Codes like `BELOW_MINIMUM` appear only as small secondary labels.
- Names and labels come from data; nothing hardcoded.
- Dates shown as "10 Dec 2026" in text; inputs use native date/month pickers.

---

## 11. Out of scope for UI v1

Login and roles, approval workflow screens, notifications, alternative plan comparison, AI chat, Google Sheets export, dark mode, other languages, reset button in the UI.

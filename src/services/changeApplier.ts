import { randomUUID } from 'node:crypto';
import { analyzeImpact } from '@/domain/impact';
import { ownRegularProcessIds, resolveLockedEntries } from '@/domain/dayStatus';
import { datesInMonth, monthOf } from '@/domain/dates';
import { generate } from '@/domain/generate';
import type {
  CoverAssignment,
  EngineConfig,
  EngineInputs,
  ImpactReport,
  MonthStr,
  Origin,
  RosterEntry,
  RosterState,
} from '@/domain/types';
import { buildEngineConfig, buildEngineInputs, type ConfigBundle } from './configLoader';
import { findAllRosters, updateRoster } from '@/repositories/rosterRepository';
import {
  createManyRosterEntries,
  deleteRosterEntriesByRosterId,
  deleteRosterEntry,
  findRosterEntriesByRosterId,
  updateRosterEntry,
} from '@/repositories/rosterEntryRepository';
import {
  createManyCoverAssignments,
  deleteCoverAssignment,
  deleteCoverAssignmentsByRosterId,
  findCoverAssignmentsByRosterId,
} from '@/repositories/coverAssignmentRepository';
import { createAuditEntry } from '@/repositories/auditEntryRepository';
import type { RepoClient } from '@/repositories/transaction';

export interface ChangeImpact {
  month: MonthStr;
  impact: ImpactReport;
}

/**
 * Which existing roster months a change can touch:
 * - `all`: every existing roster month
 * - `none`: name-only or non-scheduling changes; no roster is touched
 * - `{ dates }`: only the roster months that contain one of `dates`
 */
export type TouchScope = 'all' | 'none' | { dates: string[] };

export interface ApplyChangeOptions {
  label: string;
  payload: Record<string, unknown>;
  baseline: ConfigBundle;
  after: ConfigBundle;
  scope: TouchScope;
  /** Audit kind; defaults to CONFIG_CHANGE. */
  kind?: string;
  /** Employee deactivation: remove this employee's entries and covers from all rosters. */
  deactivatedEmployeeId?: string;
  client: RepoClient;
}

export interface StoredEntry {
  id: string;
  employeeId: string;
  date: string;
  status: string;
  origin: string;
}

export interface StoredCover {
  id: string;
  processId: string;
  employeeId: string;
  date: string;
  allocationPercent: number;
  origin: string;
}

function toRosterState(
  month: MonthStr,
  entries: Array<{ employeeId: string; date: string; status: string; origin: string }>,
  covers: Array<{
    processId: string;
    employeeId: string;
    date: string;
    allocationPercent: number;
    origin: string;
  }>,
): RosterState {
  return {
    month,
    entries: entries.map((entry) => ({
      employeeId: entry.employeeId,
      date: entry.date,
      status: entry.status as RosterEntry['status'],
      origin: entry.origin as Origin,
    })),
    covers: covers.map((cover) => ({
      processId: cover.processId,
      employeeId: cover.employeeId,
      date: cover.date,
      allocationPercent: cover.allocationPercent,
      origin: cover.origin as CoverAssignment['origin'],
    })),
  };
}

export interface TransformInput {
  month: MonthStr;
  entries: StoredEntry[];
  covers: StoredCover[];
  afterConfig: EngineConfig;
  afterInputs: EngineInputs;
  deactivatedEmployeeId?: string;
}

/**
 * In-memory recompute for the change flow: removes a deactivated employee's
 * rows when requested and reapplies INPUT_LOCKED rows and row 4 (cover-only
 * employees). Pure; no writes. Returns new arrays.
 */
export function transformRosterState(input: TransformInput): {
  entries: StoredEntry[];
  covers: StoredCover[];
} {
  const { month, afterConfig, afterInputs, deactivatedEmployeeId } = input;
  const entries = input.entries
    .filter((entry) => entry.employeeId !== deactivatedEmployeeId)
    .map((entry) => ({ ...entry }));
  const covers = input.covers
    .filter((cover) => cover.employeeId !== deactivatedEmployeeId)
    .map((cover) => ({ ...cover }));

  const dates = datesInMonth(month);
  const lockedEntries = resolveLockedEntries(afterConfig, afterInputs, dates);
  const lockedByKey = new Map(
    lockedEntries.map((entry) => [`${entry.employeeId}|${entry.date}`, entry]),
  );

  const coversByEmployeeDate = new Map<string, StoredCover[]>();
  for (const cover of covers) {
    const key = `${cover.employeeId}|${cover.date}`;
    const list = coversByEmployeeDate.get(key);
    if (list) list.push(cover);
    else coversByEmployeeDate.set(key, [cover]);
  }

  const activeEmployeeIds = new Set(
    afterConfig.employees.filter((employee) => employee.isActive).map((employee) => employee.id),
  );
  const ownProcessCount = new Map<string, number>();
  const ownCount = (employeeId: string): number => {
    let count = ownProcessCount.get(employeeId);
    if (count === undefined) {
      count = ownRegularProcessIds(afterConfig, employeeId).length;
      ownProcessCount.set(employeeId, count);
    }
    return count;
  };

  for (const entry of entries) {
    const key = `${entry.employeeId}|${entry.date}`;
    const locked = lockedByKey.get(key);
    const coverList = coversByEmployeeDate.get(key) ?? [];
    const isActive = activeEmployeeIds.has(entry.employeeId);

    let status = entry.status;
    let origin = entry.origin;

    if (!isActive) {
      // Inactive employees have no active roster rows; leave stored values if any.
    } else if (locked && locked.status !== 'PUBLIC_HOLIDAY' && locked.status !== 'NON_OPERATING') {
      status = locked.status;
      origin = 'INPUT_LOCKED';
    } else if (coverList.length > 0 && ownCount(entry.employeeId) === 0) {
      // Row 4: a cover-only employee works on the covered date.
      status = 'WORKING';
      origin = coverList.some((cover) => cover.origin === 'MANUAL') ? 'MANUAL' : 'GENERATED';
    } else if (locked) {
      status = locked.status;
      origin = 'INPUT_LOCKED';
    } else if (entry.origin === 'INPUT_LOCKED') {
      // The day is no longer locked: return to an editable working day.
      status = 'WORKING';
      origin = 'GENERATED';
    }

    entry.status = status;
    entry.origin = origin;
  }

  return { entries, covers };
}

/**
 * Apply the shared change flow (DOMAIN_RULES section 10) inside the caller's
 * transaction:
 * 1. select existing rosters for the touched months
 * 2. recompute INPUT_LOCKED entries (including deactivation cleanup)
 * 3. optional REPAIR_WINDOW when autoRepairOnInputChange is on
 * 4. build the impact report (baseline vs hypothetical)
 * 5. revert touched PUBLISHED rosters to DRAFT with revision + 1
 * 6. write one audit entry per touched roster
 */
export async function applyChange(options: ApplyChangeOptions): Promise<ChangeImpact[]> {
  const { baseline, after, scope, client, label, payload } = options;
  if (scope === 'none') return [];

  const allRosters = await findAllRosters(client);
  const targetMonths = scope === 'all' ? null : new Set(scope.dates.map((date) => monthOf(date)));
  const touched = allRosters
    .filter((roster) => targetMonths === null || targetMonths.has(roster.month))
    .sort((a, b) => (a.month < b.month ? -1 : a.month > b.month ? 1 : 0));

  if (touched.length === 0) return [];

  const baselineConfig = buildEngineConfig(baseline);
  const afterConfig = buildEngineConfig(after);
  const afterInputs = buildEngineInputs(after);

  const results: ChangeImpact[] = [];

  for (const roster of touched) {
    const month = roster.month as MonthStr;
    const storedEntryRows = await findRosterEntriesByRosterId(roster.id, client);
    const storedCoverRows = await findCoverAssignmentsByRosterId(roster.id, client);

    const storedEntries: StoredEntry[] = storedEntryRows.map((row) => ({
      id: row.id,
      employeeId: row.employeeId,
      date: row.date,
      status: row.status,
      origin: row.origin,
    }));
    const storedCovers: StoredCover[] = storedCoverRows.map((row) => ({
      id: row.id,
      processId: row.processId,
      employeeId: row.employeeId,
      date: row.date,
      allocationPercent: row.allocationPercent,
      origin: row.origin,
    }));

    // Baseline = stored state with the old configuration/inputs.
    const baselineState = toRosterState(month, storedEntries, storedCovers);

    const transformed = transformRosterState({
      month,
      entries: storedEntries,
      covers: storedCovers,
      afterConfig,
      afterInputs,
      deactivatedEmployeeId: options.deactivatedEmployeeId,
    });
    let nextEntries = transformed.entries;
    let nextCovers = transformed.covers;

    // Persist changed rows and remove rows deleted by employee deactivation.
    const nextEntryById = new Map(nextEntries.map((entry) => [entry.id, entry]));
    for (const entry of storedEntries) {
      const afterEntry = nextEntryById.get(entry.id);
      if (!afterEntry) {
        await deleteRosterEntry(entry.id, client);
        continue;
      }
      if (afterEntry.status !== entry.status || afterEntry.origin !== entry.origin) {
        await updateRosterEntry(
          entry.id,
          { status: afterEntry.status, origin: afterEntry.origin },
          client,
        );
      }
    }
    const nextCoverIds = new Set(nextCovers.map((cover) => cover.id));
    for (const cover of storedCovers) {
      if (!nextCoverIds.has(cover.id)) {
        await deleteCoverAssignment(cover.id, client);
      }
    }

    // Optional auto repair over the affected dates of this month.
    let autoRepaired = false;
    const monthDates = datesInMonth(month);
    const affectedDates =
      scope === 'all' ? monthDates : monthDates.filter((date) => scope.dates.includes(date));
    if (after.settings.autoRepairOnInputChange && affectedDates.length > 0) {
      const from = affectedDates[0];
      const to = affectedDates[affectedDates.length - 1];
      if (from && to) {
        const existingState = toRosterState(month, nextEntries, nextCovers);
        const result = generate(afterConfig, afterInputs, {
          month,
          mode: 'REPAIR_WINDOW',
          window: { from, to },
          existing: existingState,
        });
        await deleteRosterEntriesByRosterId(roster.id, client);
        await deleteCoverAssignmentsByRosterId(roster.id, client);
        nextEntries = result.roster.entries.map((entry) => ({
          id: randomUUID(),
          employeeId: entry.employeeId,
          date: entry.date,
          status: entry.status,
          origin: entry.origin,
        }));
        nextCovers = result.roster.covers.map((cover) => ({
          id: randomUUID(),
          processId: cover.processId,
          employeeId: cover.employeeId,
          date: cover.date,
          allocationPercent: cover.allocationPercent,
          origin: cover.origin,
        }));
        await createManyRosterEntries(
          nextEntries.map((entry) => ({
            id: entry.id,
            roster: roster.id,
            rosterId: roster.id,
            employee: entry.employeeId,
            employeeId: entry.employeeId,
            date: entry.date,
            status: entry.status,
            origin: entry.origin,
          })),
          client,
        );
        await createManyCoverAssignments(
          nextCovers.map((cover) => ({
            id: cover.id,
            roster: roster.id,
            rosterId: roster.id,
            process: cover.processId,
            processId: cover.processId,
            employee: cover.employeeId,
            employeeId: cover.employeeId,
            date: cover.date,
            allocationPercent: cover.allocationPercent,
            origin: cover.origin,
          })),
          client,
        );
        autoRepaired = true;
      }
    }

    const hypotheticalState = toRosterState(month, nextEntries, nextCovers);
    const impact = analyzeImpact(
      baselineState,
      hypotheticalState,
      afterConfig,
      month,
      baselineConfig,
      afterConfig,
    );

    if (roster.status === 'PUBLISHED') {
      await updateRoster(
        roster.id,
        { status: 'DRAFT', revision: roster.revision + 1, publishedAt: null },
        client,
      );
    }

    await createAuditEntry(
      {
        roster: roster.id,
        rosterId: roster.id,
        kind: options.kind ?? 'CONFIG_CHANGE',
        summary: label,
        payload: JSON.stringify({
          ...payload,
          rosterId: roster.id,
          month: roster.month,
          ...(autoRepaired ? { autoRepaired: true } : {}),
        }),
        actor: 'demo',
      },
      client,
    );

    results.push({ month, impact });
  }

  return results;
}

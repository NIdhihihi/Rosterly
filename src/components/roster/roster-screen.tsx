'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { apiFetch } from '@/lib/apiClient';
import { addDays, daysInMonth, firstDayOfMonth, formatDateLabel, weekdayOf } from '@/lib/date';
import { RosterCell, Legend, RowHeader, rosterCellLabel } from '@/components/roster/cell';
import { ProcessDayInspector } from '@/components/roster/process-day-inspector';
import { Button } from '@/components/ui/button';
import { Card, CardTitle, StatCard } from '@/components/ui/card';
import { EmptyState, Spinner } from '@/components/ui/feedback';
import { Alert } from '@/components/ui/feedback';
import { Modal } from '@/components/ui/overlay';
import { DateInput, Checkbox, NumberInput } from '@/components/ui/inputs';
import { SegmentedControl } from '@/components/ui/tabs';
import { Tabs } from '@/components/ui/tabs';
import { Select } from '@/components/ui/inputs';
import { Drawer } from '@/components/ui/overlay';
import { AuditList } from '@/components/ui/audit-list';
import { dayStatusLabel } from '@/components/ui/badge';
import type { DayStatus, Origin } from '@/domain/types';

interface Pod {
  id: string;
  name: string;
  leadEmployeeId: string | null;
  isActive: boolean;
}

interface Employee {
  id: string;
  fullName: string;
  employeeCode: string;
  podId: string | null;
  isActive: boolean;
  weeklyOffPolicy?: 'FIXED_DAYS' | 'FLEXIBLE';
  fixedWeeklyOffWeekdays?: number[];
  weeklyOffsPerWeek?: number | null;
  preferredWeeklyOffWeekdays?: number[];
}

interface Assignment {
  employeeId: string;
  processId?: string;
  allocationPercent?: number;
  isBackupOnly: boolean;
}

interface RosterEntry {
  id: string;
  employeeId: string;
  date: string;
  status: DayStatus;
  origin: Origin;
}

interface Cover {
  id: string;
  employeeId: string;
  date: string;
  processId: string;
}

interface RosterData {
  roster: { month: string; status: string; revision: number };
  entries: RosterEntry[];
  covers: Cover[];
  coverage: { cells: CoverageCell[]; brandDays: BrandDay[] };
  conflicts: Conflict[];
}

interface CoverageCell {
  processId: string;
  brandId: string;
  date: string;
  required: number;
  available: number;
  status: 'NOT_REQUIRED' | 'GAP' | 'AT_MINIMUM' | 'COVERED';
  availableEmployeeIds: string[];
}

interface BrandDay {
  brandId: string;
  date: string;
  status: 'NOT_REQUIRED' | 'GAP' | 'AT_MINIMUM' | 'COVERED';
}

interface Conflict {
  id: string;
  code: string;
  severity: 'ERROR' | 'WARNING' | 'INFO';
  isRollup?: boolean;
  scope: {
    date?: string;
    brandId?: string;
    processId?: string;
    employeeId?: string;
    podId?: string;
  };
  explanation?: string;
  causes?: Array<{ type?: string; employeeId?: string }>;
}

interface Brand {
  id: string;
  name: string;
  isActive: boolean;
}

interface Process {
  id: string;
  brandId: string;
  processTypeId: string;
  name: string;
  calendarProfileId: string;
  minStaffDefault: number;
  shiftStart: string | null;
  shiftEnd: string | null;
  isActive: boolean;
}

interface Calendar {
  id: string;
  name: string;
  holidayBehaviour: 'OPERATES' | 'CLOSED';
  days: Array<{ weekday: number; operates: boolean }>;
}

interface GenerationSummary {
  entries: number;
  covers: number;
  errors: number;
  warnings: number;
  info: number;
  iterations: number;
  mode: string;
}

interface ApiErrorShape {
  error?: { code?: string; message?: string };
}

interface DeltaConflict {
  severity: 'ERROR' | 'WARNING' | 'INFO';
  isRollup?: boolean;
}

function coverageStatusLabel(status: CoverageCell['status']): string {
  if (status === 'GAP') return 'gap';
  if (status === 'AT_MINIMUM') return 'at minimum';
  if (status === 'COVERED') return 'covered';
  return 'not required';
}

function formatDelta(
  delta: { added: DeltaConflict[]; removed: DeltaConflict[] } | undefined,
): string | null {
  if (!delta) return null;
  const count = (list: DeltaConflict[], severity: DeltaConflict['severity']) =>
    list.filter((item) => item.severity === severity && !item.isRollup).length;
  const removed = count(delta.removed, 'ERROR');
  const added = count(delta.added, 'ERROR');
  return `${removed} ${removed === 1 ? 'error' : 'errors'} removed · ${added} added`;
}

async function readError(response: Response): Promise<string> {
  try {
    const json = (await response.json()) as ApiErrorShape;
    return json.error?.message ?? `Request failed (${response.status})`;
  } catch {
    return `Request failed (${response.status})`;
  }
}

const WEEKDAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export function RosterScreen({
  month,
  initialView = 'company',
  initialProcessId,
  initialDate,
}: {
  month: string;
  initialView?: 'company' | 'pod' | 'brand' | 'process' | 'employee';
  initialProcessId?: string;
  initialDate?: string;
}) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [data, setData] = useState<RosterData | null>(null);
  const [pods, setPods] = useState<Pod[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [brands, setBrands] = useState<Brand[]>([]);
  const [processes, setProcesses] = useState<Process[]>([]);
  const [calendars, setCalendars] = useState<Calendar[]>([]);
  const [view, setView] = useState(initialView);
  const [podId, setPodId] = useState('');
  const [brandId, setBrandId] = useState('');
  const [processId, setProcessId] = useState(initialProcessId ?? '');
  const [employeeId, setEmployeeId] = useState('');
  const [inspector, setInspector] = useState<{ employeeId: string; date: string } | null>(null);
  const [coverageInspector, setCoverageInspector] = useState<{
    processId: string;
    date: string;
  } | null>(
    initialProcessId && initialDate ? { processId: initialProcessId, date: initialDate } : null,
  );
  const [mutationError, setMutationError] = useState<string | null>(null);
  const [mutationLoading, setMutationLoading] = useState(false);
  const [coverProcessId, setCoverProcessId] = useState('');
  const [coverAllocation, setCoverAllocation] = useState('50');
  const [generateOpen, setGenerateOpen] = useState(false);
  const [mode, setMode] = useState<'FULL' | 'PRESERVE_MANUAL' | 'REPAIR_WINDOW'>('FULL');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [employeeIds, setEmployeeIds] = useState<string[]>([]);
  const [generating, setGenerating] = useState(false);
  const [generateError, setGenerateError] = useState<string | null>(null);
  const [summary, setSummary] = useState<GenerationSummary | null>(null);
  const [resultOpen, setResultOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [auditItems, setAuditItems] = useState<
    Array<{ id: string; kind: string; summary: string; createdAt: string }>
  >([]);
  const [toolbarError, setToolbarError] = useState<string | null>(null);
  const [auditCursor, setAuditCursor] = useState<string | null>(null);
  const [mutationDelta, setMutationDelta] = useState<string | null>(null);

  const load = useCallback(
    async (options?: { silent?: boolean }) => {
      if (!options?.silent) setLoading(true);
      setError(null);
      setNotFound(false);
      try {
        const [
          rosterRes,
          podsRes,
          employeesRes,
          assignmentsRes,
          brandsRes,
          processesRes,
          calendarsRes,
        ] = await Promise.all([
          apiFetch(`/api/v1/rosters/${month}`),
          apiFetch('/api/v1/pods'),
          apiFetch('/api/v1/employees'),
          apiFetch('/api/v1/assignments'),
          apiFetch('/api/v1/brands'),
          apiFetch('/api/v1/processes'),
          apiFetch('/api/v1/calendars'),
        ]);

        if (!podsRes.ok || !employeesRes.ok || !assignmentsRes.ok) {
          setError('Could not load roster configuration.');
          return;
        }

        const [podsJson, employeesJson, assignmentsJson, brandsJson, processesJson, calendarsJson] =
          await Promise.all([
            podsRes.json(),
            employeesRes.json(),
            assignmentsRes.json(),
            brandsRes.json(),
            processesRes.json(),
            calendarsRes.json(),
          ]);
        setPods(Array.isArray(podsJson?.items) ? (podsJson.items as Pod[]) : []);
        setEmployees(
          Array.isArray(employeesJson?.items)
            ? (employeesJson.items as Employee[]).filter((employee) => employee.isActive)
            : [],
        );
        setAssignments(
          Array.isArray(assignmentsJson?.items) ? (assignmentsJson.items as Assignment[]) : [],
        );
        setBrands(
          Array.isArray(brandsJson?.items)
            ? (brandsJson.items as Brand[]).filter((brand) => brand.isActive)
            : [],
        );
        setProcesses(
          Array.isArray(processesJson?.items)
            ? (processesJson.items as Process[]).filter((process) => process.isActive)
            : [],
        );
        setCalendars(
          Array.isArray(calendarsJson?.items) ? (calendarsJson.items as Calendar[]) : [],
        );
        setPodId((current) => current || (podsJson?.items?.[0]?.id ?? ''));
        setBrandId(
          (current) =>
            current || (brandsJson?.items?.find((brand: Brand) => brand.isActive)?.id ?? ''),
        );
        setProcessId(
          (current) =>
            current ||
            (processesJson?.items?.find((process: Process) => process.isActive)?.id ?? ''),
        );
        setEmployeeId(
          (current) =>
            current ||
            (employeesJson?.items?.find((employee: Employee) => employee.isActive)?.id ?? ''),
        );

        if (rosterRes.status === 404) {
          setData(null);
          setNotFound(true);
          return;
        }
        if (!rosterRes.ok) {
          setError(await readError(rosterRes));
          return;
        }
        setData((await rosterRes.json()) as RosterData);
      } catch {
        setError('Network error. Check your connection and retry.');
      } finally {
        if (!options?.silent) setLoading(false);
      }
    },
    [month],
  );

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  const dates = useMemo(() => {
    const count = daysInMonth(month);
    const first = firstDayOfMonth(month);
    return Array.from({ length: count }, (_, index) => addDays(first, index));
  }, [month]);

  const employeeAssignments = useCallback(
    (employeeId: string) =>
      assignments.filter((assignment) => assignment.employeeId === employeeId),
    [assignments],
  );

  const employeeTag = useCallback(
    (employeeId: string) => {
      const list = employeeAssignments(employeeId);
      if (list.length === 0) return 'No assignment';
      if (list.every((assignment) => assignment.isBackupOnly)) return 'Backup only';
      return undefined;
    },
    [employeeAssignments],
  );

  const openInspector = (employeeId: string, date: string) => {
    setMutationDelta(null);
    setMutationError(null);
    setInspector({ employeeId, date });
  };

  const editEntry = async (status: 'WORKING' | 'WEEKLY_OFF') => {
    if (!inspector || !data) return;
    setMutationLoading(true);
    setMutationError(null);
    setMutationDelta(null);
    try {
      const response = await apiFetch(`/api/v1/rosters/${month}/entries`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          expectedRevision: data.roster.revision,
          changes: [{ employeeId: inspector.employeeId, date: inspector.date, status }],
        }),
      });
      if (!response.ok) {
        setMutationError(await readError(response));
        return;
      }
      const json = (await response.json()) as {
        revision: number;
        entries: RosterEntry[];
        delta?: { added: DeltaConflict[]; removed: DeltaConflict[] };
        conflicts: Conflict[];
      };
      setMutationDelta(formatDelta(json.delta));
      await load({ silent: true });
      const updatedByKey = new Map(
        json.entries.map((entry) => [`${entry.employeeId}|${entry.date}`, entry]),
      );
      setData((current) =>
        current
          ? {
              ...current,
              roster: { ...current.roster, revision: json.revision, status: 'DRAFT' },
              entries:
                updatedByKey.size > 0
                  ? current.entries.map(
                      (entry) => updatedByKey.get(`${entry.employeeId}|${entry.date}`) ?? entry,
                    )
                  : current.entries,
              conflicts: json.conflicts,
            }
          : current,
      );
    } catch {
      setMutationError('Network error. Try again.');
    } finally {
      setMutationLoading(false);
    }
  };

  const removeCover = async (coverId: string) => {
    if (!data) return;
    setMutationLoading(true);
    setMutationError(null);
    try {
      const response = await apiFetch(
        `/api/v1/rosters/${month}/covers/${coverId}?expectedRevision=${data.roster.revision}`,
        { method: 'DELETE' },
      );
      if (!response.ok) {
        setMutationError(await readError(response));
        return;
      }
      await load({ silent: true });
    } catch {
      setMutationError('Network error. Try again.');
    } finally {
      setMutationLoading(false);
    }
  };

  const addCover = async () => {
    if (!inspector || !data || !coverProcessId) {
      setMutationError('Choose a process before adding a cover.');
      return;
    }
    setMutationLoading(true);
    setMutationError(null);
    try {
      const response = await apiFetch(`/api/v1/rosters/${month}/covers`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          expectedRevision: data.roster.revision,
          processId: coverProcessId,
          employeeId: inspector.employeeId,
          date: inspector.date,
          allocationPercent: Number(coverAllocation),
        }),
      });
      if (!response.ok) {
        setMutationError(await readError(response));
        return;
      }
      await load({ silent: true });
    } catch {
      setMutationError('Network error. Try again.');
    } finally {
      setMutationLoading(false);
    }
  };

  const validateRoster = async () => {
    if (!data) return;
    setToolbarError(null);
    try {
      const response = await apiFetch(`/api/v1/rosters/${month}/validate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      });
      if (!response.ok) {
        setToolbarError(await readError(response));
        return;
      }
      const json = (await response.json()) as { conflicts: Conflict[] };
      setData((current) => (current ? { ...current, conflicts: json.conflicts } : current));
    } catch {
      setToolbarError('Network error. Try again.');
    }
  };

  const publishRoster = async () => {
    if (!data) return;
    setToolbarError(null);
    try {
      const response = await apiFetch(`/api/v1/rosters/${month}/publish`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ expectedRevision: data.roster.revision }),
      });
      if (!response.ok) {
        setToolbarError(await readError(response));
        return;
      }
      await load();
    } catch {
      setToolbarError('Network error. Try again.');
    }
  };

  const unpublishRoster = async () => {
    if (!data) return;
    setToolbarError(null);
    try {
      const response = await apiFetch(`/api/v1/rosters/${month}/unpublish`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ expectedRevision: data.roster.revision }),
      });
      if (!response.ok) {
        setToolbarError(await readError(response));
        return;
      }
      await load();
    } catch {
      setToolbarError('Network error. Try again.');
    }
  };

  const openHistory = async () => {
    setHistoryOpen(true);
    try {
      const response = await apiFetch(`/api/v1/rosters/${month}/audit?limit=50`);
      if (response.ok) {
        const json = (await response.json()) as {
          items: Array<{ id: string; kind: string; summary: string; createdAt: string }>;
          nextCursor: string | null;
        };
        setAuditItems(json.items ?? []);
        setAuditCursor(json.nextCursor ?? null);
      }
    } catch {
      setAuditItems([]);
      setAuditCursor(null);
    }
  };

  const loadMoreHistory = async () => {
    if (!auditCursor) return;
    try {
      const response = await apiFetch(
        `/api/v1/rosters/${month}/audit?limit=50&cursor=${encodeURIComponent(auditCursor)}`,
      );
      if (!response.ok) return;
      const json = (await response.json()) as {
        items: Array<{ id: string; kind: string; summary: string; createdAt: string }>;
        nextCursor: string | null;
      };
      setAuditItems((current) => [...current, ...(json.items ?? [])]);
      setAuditCursor(json.nextCursor ?? null);
    } catch {
      // Keep the loaded history when the next page fails.
    }
  };

  const openGenerate = () => {
    setGenerateError(null);
    setFrom('');
    setTo('');
    setEmployeeIds([]);
    setMode(data ? 'PRESERVE_MANUAL' : 'FULL');
    setGenerateOpen(true);
  };

  const generate = async () => {
    setGenerating(true);
    setGenerateError(null);
    try {
      const body: {
        month: string;
        mode: typeof mode;
        expectedRevision?: number;
        window?: { from: string; to: string; employeeIds?: string[] };
      } = { month, mode };

      if (data) body.expectedRevision = data.roster.revision;
      if (mode === 'REPAIR_WINDOW') {
        if (!from || !to) {
          setGenerateError('Enter both a From date and a To date.');
          setGenerating(false);
          return;
        }
        body.window = {
          from,
          to,
          ...(employeeIds.length > 0 ? { employeeIds } : {}),
        };
      }

      const response = await apiFetch('/api/v1/rosters/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (!response.ok) {
        setGenerateError(await readError(response));
        return;
      }
      const json = (await response.json()) as RosterData & { summary: GenerationSummary };
      setData(json);
      setSummary(json.summary);
      setNotFound(false);
      setGenerateOpen(false);
      setResultOpen(true);
    } catch {
      setGenerateError('Network error. Try again.');
    } finally {
      setGenerating(false);
    }
  };

  const groupedEmployees = useMemo(() => {
    const activePods = pods.filter((pod) => pod.isActive);
    const groups = activePods
      .map((pod) => ({
        pod,
        employees: employees
          .filter((employee) => employee.podId === pod.id)
          .sort((a, b) => {
            if (pod.leadEmployeeId === a.id && pod.leadEmployeeId !== b.id) return -1;
            if (pod.leadEmployeeId === b.id && pod.leadEmployeeId !== a.id) return 1;
            return a.employeeCode.localeCompare(b.employeeCode);
          }),
      }))
      .filter((group) => group.employees.length > 0);
    const ungrouped = employees
      .filter((employee) => !activePods.some((pod) => pod.id === employee.podId))
      .sort((a, b) => a.employeeCode.localeCompare(b.employeeCode));
    if (ungrouped.length > 0) {
      groups.push({
        pod: { id: '__ungrouped', name: 'Unassigned pod', leadEmployeeId: null, isActive: true },
        employees: ungrouped,
      });
    }
    return groups;
  }, [employees, pods]);

  if (loading) {
    return (
      <div className="p-6">
        <Spinner label="Loading roster" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-6">
        <EmptyState
          title="Something went wrong"
          description={error}
          action={<Button onClick={() => void load()}>Retry</Button>}
        />
      </div>
    );
  }

  if (notFound || !data) {
    return (
      <>
        <div className="space-y-4 p-6">
          <h1 className="text-text text-2xl font-semibold">Roster — {month}</h1>
          <EmptyState
            title={`No roster for ${month} yet`}
            description="Generate a roster to start scheduling and checking coverage."
            action={
              <Button onClick={openGenerate} aria-label="Generate roster">
                Generate roster
              </Button>
            }
          />
        </div>
        <Modal
          open={generateOpen}
          onClose={() => (generating ? undefined : setGenerateOpen(false))}
          title="Generate roster"
          description={`Build the roster for ${month}.`}
          footer={
            <>
              <Button
                variant="secondary"
                onClick={() => setGenerateOpen(false)}
                disabled={generating}
              >
                Cancel
              </Button>
              <Button onClick={generate} loading={generating}>
                Generate
              </Button>
            </>
          }
        >
          {generateError ? (
            <Alert tone="error" title="Could not generate">
              {generateError}
            </Alert>
          ) : null}
          <div className="mt-4 space-y-4">
            <div>
              <p className="text-text mb-2 text-sm font-medium">Mode</p>
              <SegmentedControl
                label="Generation mode"
                options={[
                  { id: 'FULL', label: 'FULL' },
                  { id: 'PRESERVE_MANUAL', label: 'PRESERVE_MANUAL' },
                  { id: 'REPAIR_WINDOW', label: 'REPAIR_WINDOW' },
                ]}
                value={mode}
                onChange={(value) => setMode(value as 'FULL' | 'PRESERVE_MANUAL' | 'REPAIR_WINDOW')}
              />
            </div>
            {mode === 'REPAIR_WINDOW' ? (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <label className="text-text text-sm">
                    From
                    <DateInput
                      id="empty-repair-from"
                      aria-label="Repair window from"
                      value={from}
                      min={`${month}-01`}
                      max={`${month}-${String(daysInMonth(month)).padStart(2, '0')}`}
                      onChange={(event) => setFrom(event.target.value)}
                    />
                  </label>
                  <label className="text-text text-sm">
                    To
                    <DateInput
                      id="empty-repair-to"
                      aria-label="Repair window to"
                      value={to}
                      min={`${month}-01`}
                      max={`${month}-${String(daysInMonth(month)).padStart(2, '0')}`}
                      onChange={(event) => setTo(event.target.value)}
                    />
                  </label>
                </div>
                <div>
                  <p className="text-text mb-2 text-sm font-medium">Employees (optional)</p>
                  <div className="max-h-40 space-y-1 overflow-y-auto">
                    {employees.map((employee) => (
                      <Checkbox
                        key={employee.id}
                        id={`empty-repair-${employee.id}`}
                        label={employee.fullName}
                        checked={employeeIds.includes(employee.id)}
                        onChange={(event) =>
                          setEmployeeIds((current) =>
                            event.target.checked
                              ? [...current, employee.id]
                              : current.filter((id) => id !== employee.id),
                          )
                        }
                      />
                    ))}
                  </div>
                </div>
              </div>
            ) : null}
          </div>
        </Modal>
      </>
    );
  }

  const entries = data.entries ?? [];
  const covers = data.covers ?? [];
  const conflictErrors = (data.conflicts ?? []).filter(
    (conflict) => conflict.severity === 'ERROR' && !conflict.isRollup,
  );
  const publishReason =
    conflictErrors.length > 0
      ? `${conflictErrors.length} ${conflictErrors.length === 1 ? 'error blocks' : 'errors block'} publishing`
      : null;
  const conflictWarnings = (data.conflicts ?? []).filter(
    (conflict) => conflict.severity === 'WARNING',
  );

  return (
    <div className="space-y-4 p-4 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-text text-2xl font-semibold">Roster — {month}</h1>
          <p className="text-muted text-sm">
            Company · {data.roster.status} · rev {data.roster.revision}
          </p>
        </div>
        <div className="flex w-full flex-wrap gap-2 md:w-auto md:flex-nowrap">
          <Button variant="secondary" onClick={() => void load()}>
            Refresh
          </Button>
          <Button variant="secondary" onClick={() => void validateRoster()}>
            Validate
          </Button>
          <Button variant="secondary" onClick={() => void openHistory()}>
            History
          </Button>
          <Link
            href={`/api/v1/rosters/${month}/export?type=roster&format=csv`}
            className="border-border bg-surface text-text hover:bg-bg rounded-control inline-flex h-11 items-center border px-4 text-sm font-medium"
          >
            Export CSV
          </Link>
          {data.roster.status === 'PUBLISHED' ? (
            <Button variant="secondary" onClick={() => void unpublishRoster()}>
              Unpublish
            </Button>
          ) : (
            <>
              <Button
                onClick={() => void publishRoster()}
                disabled={conflictErrors.length > 0}
                title={publishReason ?? undefined}
                aria-describedby={publishReason ? 'publish-block-reason' : undefined}
              >
                Publish
              </Button>
              {publishReason ? (
                <span id="publish-block-reason" className="sr-only">
                  {publishReason}
                </span>
              ) : null}
            </>
          )}
          <Button onClick={openGenerate}>Generate</Button>
        </div>
      </div>

      {toolbarError ? (
        <Alert tone="error" title="Roster action failed">
          {toolbarError}
        </Alert>
      ) : null}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Employees" value={employees.length} hint="active" tone="neutral" />
        <StatCard
          label="Errors"
          value={conflictErrors.length}
          hint="block publishing"
          tone={conflictErrors.length > 0 ? 'error' : 'neutral'}
        />
        <StatCard
          label="Warnings"
          value={conflictWarnings.length}
          hint="review"
          tone={conflictWarnings.length > 0 ? 'warn' : 'neutral'}
        />
        <StatCard label="Days" value={dates.length} hint="planned" tone="neutral" />
      </div>

      <Tabs
        label="Roster view"
        activeId={view}
        items={[
          { id: 'company', label: 'Company' },
          { id: 'pod', label: 'Pod' },
          { id: 'brand', label: 'Brand' },
          { id: 'process', label: 'Process' },
          { id: 'employee', label: 'Employee' },
        ]}
        onChange={(next) => setView(next as 'company' | 'pod' | 'brand' | 'process' | 'employee')}
      />

      {view === 'company' ? (
        <Card className="min-w-0">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <CardTitle>Company-wide view</CardTitle>
            <Link
              href={`/rosters/${month}/conflicts`}
              className="text-primary text-sm hover:underline"
            >
              View conflicts
            </Link>
          </div>
          <Legend />
          <div className="mt-3 overflow-x-auto pb-2">
            {groupedEmployees.map(({ pod, employees: podEmployees }) => (
              <section key={pod.id} className="mb-4">
                <h3 className="text-text mb-2 text-sm font-semibold">{pod.name}</h3>
                <div className="min-w-max">
                  <div className="flex items-center">
                    <div className="sticky left-0 z-20 w-[140px] shrink-0 pr-2">
                      <span className="text-muted text-xs">Employee</span>
                    </div>
                    {dates.map((date) => {
                      const weekday = weekdayOf(date);
                      return (
                        <div key={date} className="w-10 shrink-0 px-0.5 text-center">
                          <p className="text-text text-xs font-semibold">
                            {Number(date.slice(-2))}
                          </p>
                          <p
                            className="text-muted text-[11px]"
                            aria-label={WEEKDAY_LABELS[weekday - 1]}
                          >
                            {WEEKDAY_LABELS[weekday - 1]}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                  {podEmployees.map((employee) => (
                    <div key={employee.id} className="flex min-h-14 items-center">
                      <RowHeader
                        name={employee.fullName}
                        code={employee.employeeCode}
                        podLabel={pod.id === '__ungrouped' ? undefined : pod.name}
                        tag={employeeTag(employee.id)}
                      />
                      {dates.map((date) => {
                        const entry = entries.find(
                          (item) => item.employeeId === employee.id && item.date === date,
                        );
                        if (!entry) {
                          return (
                            <div key={date} className="flex w-10 shrink-0 justify-center">
                              <span
                                className="border-border/60 text-muted flex h-9 w-10 items-center justify-center rounded-[4px] border text-xs"
                                aria-label={`${employee.fullName}, ${formatDateLabel(date)}, no entry`}
                              >
                                –
                              </span>
                            </div>
                          );
                        }
                        return (
                          <div key={date} className="flex w-10 shrink-0 justify-center">
                            <RosterCell
                              employeeName={employee.fullName}
                              dateLabel={formatDateLabel(date)}
                              status={entry.status}
                              origin={entry.origin}
                              hasCover={covers.some(
                                (cover) => cover.employeeId === employee.id && cover.date === date,
                              )}
                              onOpen={() => openInspector(employee.id, date)}
                            />
                          </div>
                        );
                      })}
                    </div>
                  ))}
                </div>
              </section>
            ))}
          </div>
        </Card>
      ) : null}

      {view === 'pod' ? (
        <Card>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <CardTitle>Pod view</CardTitle>
            <Select
              id="roster-pod-select"
              aria-label="Pod"
              value={podId}
              onChange={(event) => setPodId(event.target.value)}
              options={pods.map((pod) => ({ value: pod.id, label: pod.name }))}
            />
          </div>
          {(() => {
            const pod = pods.find((item) => item.id === podId);
            const podEmployees = employees
              .filter((employee) => employee.podId === podId)
              .sort((a, b) => {
                if (pod?.leadEmployeeId === a.id && pod?.leadEmployeeId !== b.id) return -1;
                if (pod?.leadEmployeeId === b.id && pod?.leadEmployeeId !== a.id) return 1;
                return a.employeeCode.localeCompare(b.employeeCode);
              });
            const workingToday = podEmployees.filter((employee) =>
              entries.some(
                (entry) =>
                  entry.employeeId === employee.id &&
                  entry.date === dates[0] &&
                  entry.status === 'WORKING',
              ),
            ).length;
            return (
              <>
                <p className="text-muted text-sm">
                  Employees {podEmployees.length} · Working {workingToday} · Off/leave{' '}
                  {podEmployees.length - workingToday} · Gaps today{' '}
                  {
                    (data.coverage.cells ?? []).filter(
                      (cell) => cell.date === dates[0] && cell.status === 'GAP',
                    ).length
                  }
                </p>
                <div className="mt-3 overflow-x-auto">
                  {podEmployees.map((employee) => (
                    <div key={employee.id} className="flex min-h-14 min-w-max items-center">
                      <RowHeader
                        name={employee.fullName}
                        code={employee.employeeCode}
                        podLabel={pod?.name}
                        tag={
                          pod?.leadEmployeeId === employee.id ? 'Lead' : employeeTag(employee.id)
                        }
                      />
                      {dates.map((date) => {
                        const entry = entries.find(
                          (item) => item.employeeId === employee.id && item.date === date,
                        );
                        return entry ? (
                          <div key={date} className="flex w-10 shrink-0 justify-center">
                            <RosterCell
                              employeeName={employee.fullName}
                              dateLabel={formatDateLabel(date)}
                              status={entry.status}
                              origin={entry.origin}
                              hasCover={covers.some(
                                (cover) => cover.employeeId === employee.id && cover.date === date,
                              )}
                              onOpen={() => openInspector(employee.id, date)}
                            />
                          </div>
                        ) : null;
                      })}
                    </div>
                  ))}
                </div>
              </>
            );
          })()}
        </Card>
      ) : null}

      {view === 'brand' ? (
        <Card>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <CardTitle>Brand coverage matrix</CardTitle>
            <Select
              id="roster-brand-select"
              aria-label="Brand"
              value={brandId}
              onChange={(event) => setBrandId(event.target.value)}
              options={brands.map((brand) => ({ value: brand.id, label: brand.name }))}
            />
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-sm">
              <thead>
                <tr>
                  <th className="bg-surface sticky left-0 z-10 px-2 py-2 text-left">Process</th>
                  {dates.map((date) => (
                    <th key={date} className="min-w-12 px-1 py-2 text-center">
                      {Number(date.slice(-2))}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {processes
                  .filter((process) => process.brandId === brandId)
                  .map((process) => (
                    <tr key={process.id} className="border-border border-t">
                      <th className="bg-surface sticky left-0 z-10 px-2 py-2 text-left">
                        {process.name}
                        <span className="text-muted block text-xs">
                          Need {process.minStaffDefault}
                        </span>
                      </th>
                      {dates.map((date) => {
                        const cell = (data.coverage.cells ?? []).find(
                          (item) => item.processId === process.id && item.date === date,
                        );
                        return (
                          <td key={date} className="px-1 py-2 text-center">
                            {cell ? (
                              <Link
                                href={`/rosters/${month}?view=process&processId=${process.id}&date=${date}`}
                                aria-label={`${process.name}, ${formatDateLabel(date)}, ${cell.available} of ${cell.required}, ${coverageStatusLabel(cell.status)}, showing ${cell.available}/${cell.required}`}
                                className="text-xs"
                              >
                                {cell.status === 'NOT_REQUIRED'
                                  ? '–'
                                  : `${cell.available}/${cell.required}`}
                              </Link>
                            ) : (
                              '–'
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </Card>
      ) : null}

      {view === 'process' ? (
        <Card>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <CardTitle>Process view</CardTitle>
            <Select
              id="roster-process-select"
              aria-label="Process"
              value={processId}
              onChange={(event) => setProcessId(event.target.value)}
              options={processes.map((process) => ({
                value: process.id,
                label: `${process.name} · ${brands.find((brand) => brand.id === process.brandId)?.name ?? ''}`,
              }))}
            />
          </div>
          {(() => {
            const process = processes.find((item) => item.id === processId);
            if (!process) return <p className="text-muted text-sm">No process selected.</p>;
            const calendar = calendars.find((item) => item.id === process.calendarProfileId);
            const assigned = assignments.filter(
              (assignment) => assignment.processId === process.id,
            );
            return (
              <>
                <p className="text-muted text-sm">
                  Minimum staff {process.minStaffDefault} · Shift{' '}
                  {process.shiftStart && process.shiftEnd
                    ? `${process.shiftStart}–${process.shiftEnd}`
                    : 'No shift window'}{' '}
                  · {calendar?.name ?? 'Calendar'}
                </p>
                <div className="mt-3 grid grid-cols-1 gap-2 md:grid-cols-2">
                  {assigned.map((assignment) => {
                    const employee = employees.find((item) => item.id === assignment.employeeId);
                    return employee ? (
                      <div
                        key={assignment.employeeId}
                        className="border-border rounded-control border p-2 text-sm"
                      >
                        {employee.fullName} · {assignment.allocationPercent ?? 100}%{' '}
                        {assignment.isBackupOnly ? '· Backup only' : ''}
                      </div>
                    ) : null;
                  })}
                </div>
                <div className="mt-4 overflow-x-auto">
                  {employees
                    .filter((employee) => assigned.some((item) => item.employeeId === employee.id))
                    .map((employee) => (
                      <div key={employee.id} className="flex min-h-14 min-w-max items-center">
                        <RowHeader
                          name={employee.fullName}
                          code={employee.employeeCode}
                          tag={
                            assigned.find((item) => item.employeeId === employee.id)?.isBackupOnly
                              ? 'Backup only'
                              : undefined
                          }
                        />
                        {dates.map((date) => {
                          const entry = entries.find(
                            (item) => item.employeeId === employee.id && item.date === date,
                          );
                          return entry ? (
                            <div key={date} className="flex w-10 shrink-0 justify-center">
                              <RosterCell
                                employeeName={employee.fullName}
                                dateLabel={formatDateLabel(date)}
                                status={entry.status}
                                origin={entry.origin}
                                hasCover={covers.some(
                                  (cover) =>
                                    cover.employeeId === employee.id &&
                                    cover.date === date &&
                                    cover.processId === process.id,
                                )}
                              />
                            </div>
                          ) : null;
                        })}
                      </div>
                    ))}
                </div>
              </>
            );
          })()}
        </Card>
      ) : null}

      {view === 'employee' ? (
        <Card>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <CardTitle>Employee view</CardTitle>
            <Select
              id="roster-employee-select"
              aria-label="Employee"
              value={employeeId}
              onChange={(event) => setEmployeeId(event.target.value)}
              options={employees.map((employee) => ({
                value: employee.id,
                label: `${employee.fullName} · ${employee.employeeCode}`,
              }))}
            />
          </div>
          {(() => {
            const employee = employees.find((item) => item.id === employeeId);
            if (!employee) return <p className="text-muted text-sm">No employee selected.</p>;
            const employeeEntries = entries.filter((entry) => entry.employeeId === employee.id);
            const employeeAssignments = assignments.filter(
              (assignment) => assignment.employeeId === employee.id,
            );
            return (
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_240px]">
                <div className="overflow-x-auto">
                  <div
                    className="grid min-w-[560px] grid-cols-7 gap-1"
                    aria-label={`${employee.fullName} month`}
                  >
                    {dates.map((date) => {
                      const entry = employeeEntries.find((item) => item.date === date);
                      return (
                        <div
                          key={date}
                          role="group"
                          aria-label={
                            entry
                              ? rosterCellLabel(
                                  employee.fullName,
                                  formatDateLabel(date),
                                  entry.status,
                                  entry.origin,
                                  covers.some(
                                    (cover) =>
                                      cover.employeeId === employee.id && cover.date === date,
                                  ),
                                )
                              : `${employee.fullName}, ${formatDateLabel(date)}, no entry`
                          }
                          className="border-border min-h-20 rounded-[4px] border p-1 text-xs"
                        >
                          <p className="text-muted">{Number(date.slice(-2))}</p>
                          {entry ? (
                            <p className="text-text mt-1 font-medium">
                              {dayStatusLabel(entry.status)}
                            </p>
                          ) : null}
                          {entry ? <p className="text-muted">{entry.origin}</p> : null}
                        </div>
                      );
                    })}
                  </div>
                </div>
                <aside className="border-border rounded-card border p-3 text-sm">
                  <p className="font-semibold">Assignments</p>
                  {employeeAssignments.map((assignment) => {
                    const process = processes.find((item) => item.id === assignment.processId);
                    const brand = brands.find((item) => item.id === process?.brandId);
                    return (
                      <p key={assignment.processId} className="text-muted mt-2">
                        {process?.name ?? assignment.processId} · {brand?.name ?? '—'} ·{' '}
                        {assignment.allocationPercent ?? 100}%{' '}
                        {assignment.isBackupOnly ? '· Backup only' : ''}
                      </p>
                    );
                  })}
                  <p className="mt-4 font-semibold">Weekly-off policy</p>
                  <p className="text-muted mt-1">
                    {employee.weeklyOffPolicy ?? '—'} · Quota {employee.weeklyOffsPerWeek ?? '—'}
                  </p>
                  <p className="mt-4 font-semibold">Preferred days</p>
                  <p className="text-muted mt-1">
                    {(employee.preferredWeeklyOffWeekdays ?? []).join(', ') || 'None'}
                  </p>
                </aside>
              </div>
            );
          })()}
        </Card>
      ) : null}

      <Drawer open={historyOpen} onClose={() => setHistoryOpen(false)} title="History">
        <AuditList items={auditItems} />
        {auditCursor ? (
          <Button variant="secondary" className="mt-3" onClick={() => void loadMoreHistory()}>
            Load more
          </Button>
        ) : null}
      </Drawer>

      {coverageInspector
        ? (() => {
            const process = processes.find((item) => item.id === coverageInspector.processId);
            if (!process) return null;
            const cell = (data.coverage.cells ?? []).find(
              (item) =>
                item.processId === coverageInspector.processId &&
                item.date === coverageInspector.date,
            );
            return (
              <ProcessDayInspector
                month={month}
                process={process}
                date={coverageInspector.date}
                cell={cell}
                employees={employees}
                assignments={assignments}
                entries={entries}
                conflicts={data.conflicts ?? []}
                revision={data.roster.revision}
                onClose={() => setCoverageInspector(null)}
                onChanged={() => load()}
              />
            );
          })()
        : null}

      {inspector
        ? (() => {
            const employee = employees.find((item) => item.id === inspector.employeeId);
            const entry = entries.find(
              (item) => item.employeeId === inspector.employeeId && item.date === inspector.date,
            );
            const employeeCovers = covers.filter(
              (cover) => cover.employeeId === inspector.employeeId && cover.date === inspector.date,
            );
            const locked = entry?.origin === 'INPUT_LOCKED';
            return (
              <Drawer
                open
                onClose={() => setInspector(null)}
                title={`${employee?.fullName ?? 'Employee'} · ${formatDateLabel(inspector.date)}`}
                footer={
                  <div className="flex justify-end gap-2">
                    <Button
                      variant="secondary"
                      onClick={() => editEntry('WEEKLY_OFF')}
                      disabled={locked || !entry || mutationLoading}
                    >
                      Set weekly off
                    </Button>
                    <Button
                      onClick={() => editEntry('WORKING')}
                      disabled={locked || !entry || mutationLoading}
                      loading={mutationLoading}
                    >
                      Set working
                    </Button>
                  </div>
                }
              >
                {mutationError ? (
                  <Alert tone="error" title="Change rejected">
                    {mutationError}
                  </Alert>
                ) : null}
                {mutationDelta ? (
                  <p role="status" className="text-muted text-xs">
                    {mutationDelta}
                  </p>
                ) : null}
                {entry ? (
                  <div className="space-y-3 text-sm">
                    <p className="text-text font-medium">
                      {dayStatusLabel(entry.status)} ·{' '}
                      {entry.origin === 'MANUAL'
                        ? 'Set by you'
                        : entry.origin === 'INPUT_LOCKED'
                          ? 'Locked'
                          : 'Generated'}
                    </p>
                    {locked ? (
                      <Alert tone="warning" title="Locked day">
                        This day comes from approved input or the calendar. Change it in
                        Availability or configure a requirement override.
                      </Alert>
                    ) : null}
                    {employeeCovers.length > 0 ? (
                      <div>
                        <p className="text-text font-medium">Covers</p>
                        {employeeCovers.map((cover) => (
                          <div
                            key={cover.id}
                            className="mt-2 flex items-center justify-between gap-2"
                          >
                            <span className="text-muted">
                              {processes.find((process) => process.id === cover.processId)?.name ??
                                cover.processId}
                            </span>
                            <Button
                              variant="danger"
                              size="sm"
                              onClick={() => removeCover(cover.id)}
                              loading={mutationLoading}
                            >
                              Remove cover
                            </Button>
                          </div>
                        ))}
                      </div>
                    ) : null}
                    <div className="border-border mt-3 border-t pt-3">
                      <p className="text-text font-medium">Add cover</p>
                      <div className="mt-2 grid grid-cols-1 gap-2">
                        <Select
                          id="inspector-cover-process"
                          aria-label="Cover process"
                          value={coverProcessId}
                          onChange={(event) => setCoverProcessId(event.target.value)}
                          placeholder="Choose process"
                          options={processes.map((process) => ({
                            value: process.id,
                            label: `${process.name} · ${brands.find((brand) => brand.id === process.brandId)?.name ?? ''}`,
                          }))}
                        />
                        <NumberInput
                          id="inspector-cover-allocation"
                          aria-label="Cover allocation"
                          min={1}
                          max={100}
                          value={coverAllocation}
                          onChange={(event) => setCoverAllocation(event.target.value)}
                        />
                        <Button
                          variant="secondary"
                          onClick={addCover}
                          loading={mutationLoading}
                          disabled={locked}
                        >
                          Add cover
                        </Button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <p className="text-muted text-sm">No roster entry for this day.</p>
                )}
              </Drawer>
            );
          })()
        : null}

      <Modal
        open={generateOpen}
        onClose={() => (generating ? undefined : setGenerateOpen(false))}
        title="Generate roster"
        description={`Build the roster for ${month}.`}
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setGenerateOpen(false)}
              disabled={generating}
            >
              Cancel
            </Button>
            <Button onClick={generate} loading={generating}>
              Generate
            </Button>
          </>
        }
      >
        {generateError ? (
          <Alert tone="error" title="Could not generate">
            {generateError}
          </Alert>
        ) : null}
        {data?.roster.status === 'PUBLISHED' ? (
          <Alert tone="warning" title="Published roster">
            This rebuild replaces the generated schedule and returns it to DRAFT.
          </Alert>
        ) : null}
        {data ? (
          <Alert tone="warning" title="Rebuild warning">
            FULL replaces manual edits. PRESERVE_MANUAL keeps manual entries.
          </Alert>
        ) : null}
        <div className="mt-4 space-y-4">
          <div>
            <p className="text-text mb-2 text-sm font-medium">Mode</p>
            <SegmentedControl
              label="Generation mode"
              options={[
                { id: 'FULL', label: 'FULL' },
                { id: 'PRESERVE_MANUAL', label: 'PRESERVE_MANUAL' },
                { id: 'REPAIR_WINDOW', label: 'REPAIR_WINDOW' },
              ]}
              value={mode}
              onChange={(value) => setMode(value as 'FULL' | 'PRESERVE_MANUAL' | 'REPAIR_WINDOW')}
            />
          </div>
          {mode === 'REPAIR_WINDOW' ? (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <label className="text-text text-sm">
                  From
                  <DateInput
                    id="repair-from"
                    aria-label="Repair window from"
                    value={from}
                    min={`${month}-01`}
                    max={`${month}-${String(daysInMonth(month)).padStart(2, '0')}`}
                    onChange={(event) => setFrom(event.target.value)}
                  />
                </label>
                <label className="text-text text-sm">
                  To
                  <DateInput
                    id="repair-to"
                    aria-label="Repair window to"
                    value={to}
                    min={`${month}-01`}
                    max={`${month}-${String(daysInMonth(month)).padStart(2, '0')}`}
                    onChange={(event) => setTo(event.target.value)}
                  />
                </label>
              </div>
              <div>
                <p className="text-text mb-2 text-sm font-medium">Employees (optional)</p>
                <div className="max-h-40 space-y-1 overflow-y-auto">
                  {employees.map((employee) => (
                    <Checkbox
                      key={employee.id}
                      id={`repair-${employee.id}`}
                      label={employee.fullName}
                      checked={employeeIds.includes(employee.id)}
                      onChange={(event) =>
                        setEmployeeIds((current) =>
                          event.target.checked
                            ? [...current, employee.id]
                            : current.filter((id) => id !== employee.id),
                        )
                      }
                    />
                  ))}
                </div>
              </div>
            </div>
          ) : null}
        </div>
      </Modal>

      <Modal
        open={resultOpen}
        onClose={() => setResultOpen(false)}
        title="Generation complete"
        description={`The ${month} roster was rebuilt as DRAFT.`}
        footer={
          <Link
            href={`/rosters/${month}/conflicts`}
            className="rounded-control border-border inline-flex h-11 items-center border px-4 text-sm font-medium"
          >
            View conflicts
          </Link>
        }
      >
        {summary ? (
          <div className="grid grid-cols-3 gap-2 text-center">
            <StatCard label="Entries" value={summary.entries} tone="neutral" />
            <StatCard label="Covers" value={summary.covers} tone="neutral" />
            <StatCard
              label="Errors"
              value={summary.errors}
              tone={summary.errors > 0 ? 'error' : 'neutral'}
            />
            <StatCard label="Warnings" value={summary.warnings} tone="warn" />
            <StatCard label="Info" value={summary.info} tone="info" />
            <StatCard label="Iterations" value={summary.iterations} tone="neutral" />
          </div>
        ) : null}
      </Modal>
    </div>
  );
}

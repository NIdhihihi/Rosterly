'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { apiFetch } from '@/lib/apiClient';
import { renderMessage } from '@/domain/messages';
import type { Conflict, Suggestion } from '@/domain/types';
import { formatDateLabel } from '@/lib/date';
import { Card } from '@/components/ui/card';
import { EmptyState, Spinner, Alert } from '@/components/ui/feedback';
import { Select } from '@/components/ui/inputs';
import { ConflictCard } from '@/components/roster/conflict';

interface Brand {
  id: string;
  name: string;
  isActive: boolean;
}

interface Process {
  id: string;
  brandId: string;
  name: string;
  isActive: boolean;
}

interface Employee {
  id: string;
  fullName: string;
  isActive: boolean;
}

const CAUSE_LABELS: Record<string, string> = {
  LEAVE: 'Approved leave',
  COMP_OFF: 'Comp-off',
  UNAVAILABLE: 'Unavailable',
  WEEKLY_OFF: 'Weekly off',
  WEEKLY_OFF_QUOTA_VIOLATION: 'Weekly-off quota',
  NO_REGULAR_ASSIGNEE: 'No regular assignee',
};

function causeLabel(type: string | undefined): string {
  if (!type) return 'Unknown cause';
  return CAUSE_LABELS[type] ?? type.replace(/_/g, ' ').toLowerCase();
}

export function ConflictsScreen({ month }: { month: string }) {
  const [conflicts, setConflicts] = useState<Conflict[]>([]);
  const [suggestions, setSuggestions] = useState<Record<string, Suggestion[]>>({});
  const [brands, setBrands] = useState<Brand[]>([]);
  const [processes, setProcesses] = useState<Process[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [severity, setSeverity] = useState('ALL');
  const [brandId, setBrandId] = useState('');
  const [processId, setProcessId] = useState('');
  const [date, setDate] = useState('');
  const [acting, setActing] = useState<{ conflictId: string; index: number } | null>(null);
  const [revision, setRevision] = useState(1);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [rosterRes, brandsRes, processesRes, employeesRes] = await Promise.all([
        apiFetch(`/api/v1/rosters/${month}`),
        apiFetch('/api/v1/brands'),
        apiFetch('/api/v1/processes'),
        apiFetch('/api/v1/employees'),
      ]);

      const [brandsJson, processesJson, employeesJson] = await Promise.all([
        brandsRes.ok ? brandsRes.json() : null,
        processesRes.ok ? processesRes.json() : null,
        employeesRes.ok ? employeesRes.json() : null,
      ]);
      setBrands(Array.isArray(brandsJson?.items) ? (brandsJson.items as Brand[]) : []);
      setProcesses(Array.isArray(processesJson?.items) ? (processesJson.items as Process[]) : []);
      setEmployees(Array.isArray(employeesJson?.items) ? (employeesJson.items as Employee[]) : []);

      if (rosterRes.status === 404) {
        setConflicts([]);
        setSuggestions({});
        setRevision(1);
        return;
      }
      if (!rosterRes.ok) {
        setError('Could not load conflicts.');
        return;
      }
      const json = (await rosterRes.json()) as {
        roster: { revision: number };
        conflicts: Conflict[];
      };
      setRevision(json.roster.revision);
      setConflicts(json.conflicts ?? []);
      const entries = await Promise.all(
        (json.conflicts ?? [])
          .filter((conflict) => !conflict.isRollup)
          .map(async (conflict) => {
            const response = await apiFetch(
              `/api/v1/rosters/${month}/conflicts/${encodeURIComponent(conflict.id)}/suggestions`,
            );
            if (!response.ok) return [conflict.id, []] as const;
            const result = (await response.json()) as { suggestions: Suggestion[] };
            return [conflict.id, result.suggestions ?? []] as const;
          }),
      );
      setSuggestions(Object.fromEntries(entries));
    } catch {
      setError('Network error. Check your connection and retry.');
    } finally {
      setLoading(false);
    }
  }, [month]);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  const brandById = useMemo(() => new Map(brands.map((brand) => [brand.id, brand])), [brands]);
  const processById = useMemo(
    () => new Map(processes.map((process) => [process.id, process])),
    [processes],
  );
  const employeeById = useMemo(
    () => new Map(employees.map((employee) => [employee.id, employee])),
    [employees],
  );

  const brandIdsOf = useCallback(
    (conflict: Conflict): string[] => {
      const ids = new Set<string>();
      if (conflict.scope.brandId) ids.add(conflict.scope.brandId);
      for (const id of conflict.scope.brandIds ?? []) ids.add(id);
      if (conflict.scope.processId) {
        const process = processById.get(conflict.scope.processId);
        if (process) ids.add(process.brandId);
      }
      return [...ids];
    },
    [processById],
  );

  const brandName = useCallback(
    (id: string | undefined) => (id ? (brandById.get(id)?.name ?? id) : ''),
    [brandById],
  );
  const processName = useCallback(
    (id: string | undefined) => (id ? (processById.get(id)?.name ?? id) : ''),
    [processById],
  );
  const employeeName = useCallback(
    (id: string | undefined) => (id ? (employeeById.get(id)?.fullName ?? id) : ''),
    [employeeById],
  );

  const rollups = useMemo(() => conflicts.filter((conflict) => conflict.isRollup), [conflicts]);
  const visible = useMemo(
    () =>
      conflicts.filter((conflict) => {
        if (conflict.isRollup) return false;
        if (severity !== 'ALL' && conflict.severity !== severity) return false;
        if (brandId && !brandIdsOf(conflict).includes(brandId)) return false;
        if (processId && conflict.scope.processId !== processId) return false;
        if (date && conflict.scope.date !== date) return false;
        return true;
      }),
    [conflicts, severity, brandId, processId, date, brandIdsOf],
  );

  const applySuggestion = async (conflictId: string, suggestion: Suggestion, index: number) => {
    if (!suggestion.request) return;
    setActing({ conflictId, index });
    setError(null);
    try {
      const response = await apiFetch(suggestion.request.path, {
        method: suggestion.request.method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...(suggestion.request.body ?? {}), expectedRevision: revision }),
      });
      if (!response.ok) {
        const json = (await response.json().catch(() => null)) as {
          error?: { message?: string };
        } | null;
        setError(json?.error?.message ?? 'Could not apply suggestion.');
        return;
      }
      await load();
    } catch {
      setError('Network error. Try again.');
    } finally {
      setActing(null);
    }
  };

  if (loading) {
    return (
      <div className="p-6">
        <Spinner label="Loading conflicts" />
      </div>
    );
  }

  const count = (target: Conflict['severity']) =>
    conflicts.filter((item) => item.severity === target && !item.isRollup).length;

  const brandOptions = [...new Set(conflicts.flatMap((conflict) => brandIdsOf(conflict)))]
    .map((id) => ({ value: id, label: brandName(id) }))
    .sort((a, b) => a.label.localeCompare(b.label));
  const processOptions = [
    ...new Set(
      conflicts
        .map((conflict) => conflict.scope.processId)
        .filter((id): id is string => Boolean(id)),
    ),
  ]
    .map((id) => ({ value: id, label: processName(id) }))
    .sort((a, b) => a.label.localeCompare(b.label));
  const dateOptions = [
    ...new Set(
      conflicts
        .map((conflict) => conflict.scope.date)
        .filter((value): value is string => Boolean(value)),
    ),
  ]
    .sort()
    .map((value) => ({ value, label: formatDateLabel(value) }));

  const scopeText = (conflict: Conflict): string => {
    const parts: string[] = [];
    for (const id of brandIdsOf(conflict)) parts.push(brandName(id));
    if (conflict.scope.processId) parts.push(processName(conflict.scope.processId));
    if (conflict.scope.employeeId) parts.push(employeeName(conflict.scope.employeeId));
    if (conflict.scope.date) parts.push(formatDateLabel(conflict.scope.date));
    return parts.filter(Boolean).join(' · ');
  };

  const causesText = (conflict: Conflict): string[] =>
    (conflict.causes ?? []).map((cause) => {
      const who = cause.employeeId ? `${employeeName(cause.employeeId)} — ` : '';
      return `${who}${causeLabel(cause.type)}`;
    });

  const suggestionsFor = (conflict: Conflict): Suggestion[] => suggestions[conflict.id] ?? [];

  return (
    <div className="space-y-4 p-4 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-text text-2xl font-semibold">Conflicts — {month}</h1>
          <p className="text-muted text-sm">
            Error {count('ERROR')} · Warning {count('WARNING')} · Info {count('INFO')}
          </p>
        </div>
        <Link
          href={`/api/v1/rosters/${month}/export?type=conflicts&format=csv`}
          className="border-border text-text rounded-control inline-flex h-11 items-center border px-4 text-sm font-medium"
        >
          Export CSV
        </Link>
      </div>

      {error ? (
        <Alert tone="error" title="Could not update conflicts">
          {error}
        </Alert>
      ) : null}

      <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
        <Select
          id="conflict-severity"
          aria-label="Severity"
          value={severity}
          onChange={(event) => setSeverity(event.target.value)}
          options={[
            { value: 'ALL', label: 'All severities' },
            { value: 'ERROR', label: 'Error' },
            { value: 'WARNING', label: 'Warning' },
            { value: 'INFO', label: 'Info' },
          ]}
        />
        <Select
          id="conflict-brand"
          aria-label="Brand"
          value={brandId}
          onChange={(event) => setBrandId(event.target.value)}
          options={[{ value: '', label: 'All brands' }, ...brandOptions]}
        />
        <Select
          id="conflict-process"
          aria-label="Process"
          value={processId}
          onChange={(event) => setProcessId(event.target.value)}
          options={[{ value: '', label: 'All processes' }, ...processOptions]}
        />
        <Select
          id="conflict-date"
          aria-label="Date"
          value={date}
          onChange={(event) => setDate(event.target.value)}
          options={[{ value: '', label: 'All dates' }, ...dateOptions]}
        />
      </div>

      {visible.length === 0 ? (
        <EmptyState
          title="No conflicts"
          description="No conflicts match the current filters."
          action={
            <Link className="text-primary text-sm" href={`/rosters/${month}`}>
              Back to roster
            </Link>
          }
        />
      ) : (
        <div className="space-y-3">
          {visible.map((conflict) => {
            const list = suggestionsFor(conflict);
            return (
              <ConflictCard
                key={conflict.id}
                conflict={{ ...conflict, suggestions: list }}
                scopeText={scopeText(conflict)}
                causes={causesText(conflict)}
                suggestionTexts={list.map((suggestion) =>
                  renderMessage(suggestion.summaryKey, suggestion.summaryParams ?? {}),
                )}
                onApply={(index) => {
                  const suggestion = list[index];
                  if (suggestion) void applySuggestion(conflict.id, suggestion, index);
                }}
                applyingIndex={acting?.conflictId === conflict.id ? acting.index : null}
              />
            );
          })}
        </div>
      )}

      {rollups.length > 0 ? (
        <Card>
          <details>
            <summary className="text-text cursor-pointer text-sm font-semibold">
              Cross-brand effects ({rollups.length}, not counted)
            </summary>
            <ul className="mt-3 space-y-2">
              {rollups.map((rollup) => (
                <li key={rollup.id} className="text-muted text-sm">
                  {rollup.explanation ?? rollup.code}
                </li>
              ))}
            </ul>
          </details>
        </Card>
      ) : null}
    </div>
  );
}

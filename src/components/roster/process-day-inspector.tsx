'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { apiFetch } from '@/lib/apiClient';
import { renderMessage } from '@/domain/messages';
import type { CoverageStatus, DayStatus, Origin, SuggestionType } from '@/domain/types';
import { formatDateLabel } from '@/lib/date';
import { CoverageBadge, dayStatusLabel } from '@/components/ui/badge';
import { Alert } from '@/components/ui/feedback';
import { Drawer } from '@/components/ui/overlay';
import { CauseList, SuggestionCard } from '@/components/roster/conflict';

export interface DayInspectorConflict {
  id: string;
  code: string;
  severity: 'ERROR' | 'WARNING' | 'INFO';
  isRollup?: boolean;
  scope: {
    date?: string;
    processId?: string;
    brandId?: string;
    employeeId?: string;
  };
  explanation?: string;
  causes?: Array<{ type?: string; employeeId?: string }>;
}

interface Suggestion {
  type: string;
  summaryKey: string;
  summaryParams?: Record<string, string | number>;
  request: null | {
    method: string;
    path: string;
    body?: Record<string, unknown>;
  };
  delta?: {
    added: { errors: number; warnings: number };
    removed: { errors: number; warnings: number };
    unchanged: number;
  };
}

interface InspectorCell {
  processId: string;
  date: string;
  required: number;
  available: number;
  status: CoverageStatus;
  availableEmployeeIds: string[];
}

const CAUSE_LABELS: Record<string, string> = {
  LEAVE: 'Approved leave',
  COMP_OFF: 'Comp-off',
  UNAVAILABLE: 'Unavailable',
  WEEKLY_OFF: 'Weekly off',
  WEEKLY_OFF_QUOTA_VIOLATION: 'Weekly-off quota',
  NO_REGULAR_ASSIGNEE: 'No regular assignee',
  INFEASIBLE_REQUIREMENT: 'Infeasible requirement',
};

function causeLabel(type: string | undefined): string {
  if (!type) return 'Unknown cause';
  return CAUSE_LABELS[type] ?? type.replace(/_/g, ' ').toLowerCase();
}

export function ProcessDayInspector({
  month,
  process,
  date,
  cell,
  employees,
  assignments,
  entries,
  conflicts,
  revision,
  onClose,
  onChanged,
}: {
  month: string;
  process: { id: string; name: string };
  date: string;
  cell?: InspectorCell;
  employees: Array<{ id: string; fullName: string }>;
  assignments: Array<{ employeeId: string; processId?: string; isBackupOnly: boolean }>;
  entries: Array<{ employeeId: string; date: string; status: DayStatus; origin: Origin }>;
  conflicts: DayInspectorConflict[];
  revision: number;
  onClose: () => void;
  onChanged: () => Promise<void> | void;
}) {
  const [suggestions, setSuggestions] = useState<Record<string, Suggestion[]>>({});
  const [applying, setApplying] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const related = useMemo(
    () =>
      conflicts.filter(
        (conflict) =>
          !conflict.isRollup &&
          conflict.scope.processId === process.id &&
          conflict.scope.date === date,
      ),
    [conflicts, process.id, date],
  );
  const relatedKey = related.map((conflict) => conflict.id).join('|');

  useEffect(() => {
    let cancelled = false;
    const list = relatedKey ? related : [];
    (async () => {
      const results = await Promise.all(
        list.map(async (conflict) => {
          try {
            const response = await apiFetch(
              `/api/v1/rosters/${month}/conflicts/${encodeURIComponent(conflict.id)}/suggestions`,
            );
            if (!response.ok) return [conflict.id, []] as const;
            const json = (await response.json()) as { suggestions?: Suggestion[] };
            return [conflict.id, json.suggestions ?? []] as const;
          } catch {
            return [conflict.id, []] as const;
          }
        }),
      );
      if (!cancelled) setSuggestions(Object.fromEntries(results));
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- refetch only when the conflict set changes
  }, [month, relatedKey]);

  const applySuggestion = async (conflictId: string, suggestion: Suggestion) => {
    if (!suggestion.request) return;
    setApplying(conflictId);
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
      await onChanged();
    } catch {
      setError('Network error. Try again.');
    } finally {
      setApplying(null);
    }
  };

  const employeeName = useCallback(
    (id: string | undefined) =>
      employees.find((employee) => employee.id === id)?.fullName ?? id ?? 'Unknown employee',
    [employees],
  );

  const people = useMemo(() => {
    const ids = new Set<string>();
    for (const assignment of assignments) {
      if (assignment.processId === process.id && !assignment.isBackupOnly) {
        ids.add(assignment.employeeId);
      }
    }
    for (const id of cell?.availableEmployeeIds ?? []) ids.add(id);
    return [...ids].map((id) => {
      const entry = entries.find((item) => item.employeeId === id && item.date === date);
      return {
        id,
        name: employeeName(id),
        available: (cell?.availableEmployeeIds ?? []).includes(id),
        status: entry ? dayStatusLabel(entry.status) : 'No entry',
      };
    });
  }, [assignments, cell, process.id, date, entries, employeeName]);

  return (
    <Drawer open onClose={onClose} title={`${process.name} · ${formatDateLabel(date)}`}>
      {error ? (
        <Alert tone="error" title="Could not apply suggestion">
          {error}
        </Alert>
      ) : null}
      {cell ? (
        <div className="space-y-4 text-sm">
          <div className="flex flex-wrap items-center gap-2">
            <CoverageBadge status={cell.status} />
            <span className="text-text">
              {cell.available} available of {cell.required} needed
            </span>
          </div>
          <div>
            <p className="text-text font-medium">People</p>
            {people.length === 0 ? (
              <p className="text-muted mt-1">No regular assignees for this process.</p>
            ) : (
              <ul className="mt-1 space-y-1">
                {people.map((person) => (
                  <li key={person.id} className="text-muted">
                    <span className="text-text">{person.name}</span> ·{' '}
                    {person.available ? 'Available' : 'Not available'} · {person.status}
                  </li>
                ))}
              </ul>
            )}
          </div>
          {related.length === 0 ? (
            <p className="text-muted">No conflicts on this day.</p>
          ) : (
            related.map((conflict) => {
              const causes = (conflict.causes ?? []).map((cause) => {
                const who = cause.employeeId ? `${employeeName(cause.employeeId)} — ` : '';
                return `${who}${causeLabel(cause.type)}`;
              });
              const list = suggestions[conflict.id] ?? [];
              return (
                <section
                  key={conflict.id}
                  aria-label={`${conflict.code} ${formatDateLabel(date)}`}
                  className="border-border rounded-card border p-3"
                >
                  <p className="text-muted text-xs font-semibold tracking-wide">{conflict.code}</p>
                  <p className="text-text mt-1">
                    {conflict.explanation ?? 'This conflict needs attention.'}
                  </p>
                  <CauseList causes={causes} />
                  {list.length > 0 ? (
                    <div className="mt-3 space-y-2">
                      {list.map((suggestion, index) => (
                        <SuggestionCard
                          key={`${conflict.id}-${suggestion.type}-${index}`}
                          index={index + 1}
                          type={suggestion.type as SuggestionType}
                          text={renderMessage(
                            suggestion.summaryKey,
                            suggestion.summaryParams ?? {},
                          )}
                          delta={suggestion.delta}
                          onApply={
                            suggestion.request
                              ? () => void applySuggestion(conflict.id, suggestion)
                              : undefined
                          }
                          applying={applying === conflict.id}
                        />
                      ))}
                    </div>
                  ) : null}
                </section>
              );
            })
          )}
        </div>
      ) : (
        <p className="text-muted text-sm">No coverage data for this day.</p>
      )}
    </Drawer>
  );
}

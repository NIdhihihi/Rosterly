'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { apiFetch } from '@/lib/apiClient';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState, Spinner, Alert } from '@/components/ui/feedback';
import { SeverityBadge } from '@/components/ui/badge';
import { Select } from '@/components/ui/inputs';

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
  };
  explanation?: string;
  causes?: Array<{ type: string; employeeId?: string }>;
  suggestions?: unknown[];
}

interface Suggestion {
  type: 'BACKUP_COVER' | 'SHIFT_WEEKLY_OFF' | 'ADD_ASSIGNMENT' | 'MANUAL_ESCALATION';
  summaryKey: string;
  summaryParams: Record<string, string | number>;
  request: null | {
    method: 'POST';
    path: string;
    body: Record<string, unknown>;
  };
  delta?: { added: unknown[]; removed: unknown[]; unchangedCount: number };
}

export function ConflictsScreen({ month }: { month: string }) {
  const [conflicts, setConflicts] = useState<Conflict[]>([]);
  const [suggestions, setSuggestions] = useState<Record<string, Suggestion[]>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [severity, setSeverity] = useState('ALL');
  const [brandId, setBrandId] = useState('');
  const [processId, setProcessId] = useState('');
  const [date, setDate] = useState('');
  const [acting, setActing] = useState<string | null>(null);
  const [revision, setRevision] = useState(1);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const rosterRes = await apiFetch(`/api/v1/rosters/${month}`);
      if (rosterRes.status === 404) {
        setConflicts([]);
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

  const rollups = useMemo(() => conflicts.filter((conflict) => conflict.isRollup), [conflicts]);
  const visible = useMemo(
    () =>
      conflicts.filter((conflict) => {
        if (conflict.isRollup) return false;
        if (severity !== 'ALL' && conflict.severity !== severity) return false;
        if (brandId && conflict.scope.brandId !== brandId) return false;
        if (processId && conflict.scope.processId !== processId) return false;
        if (date && conflict.scope.date !== date) return false;
        return true;
      }),
    [conflicts, severity, brandId, processId, date],
  );

  const applySuggestion = async (conflictId: string, suggestion: Suggestion) => {
    if (!suggestion.request) return;
    setActing(conflictId);
    setError(null);
    try {
      const response = await apiFetch(suggestion.request.path, {
        method: suggestion.request.method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...suggestion.request.body, expectedRevision: revision }),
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

  const brandOptions = Array.from(
    new Set(conflicts.map((conflict) => conflict.scope.brandId).filter(Boolean)),
  );
  const processOptions = Array.from(
    new Set(conflicts.map((conflict) => conflict.scope.processId).filter(Boolean)),
  );
  const dateOptions = Array.from(
    new Set(conflicts.map((conflict) => conflict.scope.date).filter(Boolean)),
  );

  return (
    <div className="space-y-4 p-4 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-text text-2xl font-semibold">Conflicts — {month}</h1>
          <p className="text-muted text-sm">
            Error {conflicts.filter((item) => item.severity === 'ERROR' && !item.isRollup).length} ·
            Warning {conflicts.filter((item) => item.severity === 'WARNING').length} · Info{' '}
            {conflicts.filter((item) => item.severity === 'INFO').length}
          </p>
        </div>
        <Link
          href={`/rosters/${month}/export?type=conflicts&format=csv`}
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
          placeholder="All brands"
          options={brandOptions.map((value) => ({ value: value!, label: value! }))}
        />
        <Select
          id="conflict-process"
          aria-label="Process"
          value={processId}
          onChange={(event) => setProcessId(event.target.value)}
          placeholder="All processes"
          options={processOptions.map((value) => ({ value: value!, label: value! }))}
        />
        <Select
          id="conflict-date"
          aria-label="Date"
          value={date}
          onChange={(event) => setDate(event.target.value)}
          placeholder="All dates"
          options={dateOptions.map((value) => ({ value: value!, label: value! }))}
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
          {visible.map((conflict) => (
            <Card key={conflict.id}>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <SeverityBadge severity={conflict.severity} />
                    <span className="text-text text-sm font-semibold">{conflict.code}</span>
                  </div>
                  <p className="text-muted mt-2 text-sm">
                    {conflict.explanation ?? 'This conflict needs attention.'}
                  </p>
                  {conflict.scope.date ? (
                    <p className="text-muted mt-1 text-xs">
                      {[conflict.scope.date, conflict.scope.brandId, conflict.scope.processId]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                  ) : null}
                  {conflict.causes?.length ? (
                    <p className="text-muted mt-2 text-xs">
                      Causes: {conflict.causes.map((cause) => cause.type).join(', ')}
                    </p>
                  ) : null}
                </div>
              </div>
              <div className="mt-3 space-y-2">
                {(suggestions[conflict.id] ?? []).map((suggestion) => (
                  <div
                    key={`${suggestion.type}-${JSON.stringify(suggestion.summaryParams)}`}
                    className="border-border rounded-card border p-3"
                  >
                    <p className="text-text text-sm font-medium">{suggestion.type}</p>
                    <p className="text-muted mt-1 text-xs">
                      {Object.entries(suggestion.summaryParams)
                        .map(([key, value]) => `${key}: ${value}`)
                        .join(' · ')}
                    </p>
                    {suggestion.request ? (
                      <Button
                        className="mt-3"
                        size="sm"
                        loading={acting === conflict.id}
                        onClick={() => applySuggestion(conflict.id, suggestion)}
                      >
                        Apply
                      </Button>
                    ) : null}
                  </div>
                ))}
              </div>
            </Card>
          ))}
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

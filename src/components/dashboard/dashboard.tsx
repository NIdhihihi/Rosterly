'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Button, LinkButton } from '@/components/ui/button';
import { Card, CardTitle, StatCard } from '@/components/ui/card';
import { EmptyState, Spinner } from '@/components/ui/feedback';
import { CoverageBadge, SeverityBadge } from '@/components/ui/badge';
import { todayIn } from '@/lib/date';
import { apiFetch } from '@/lib/apiClient';

interface RosterSummary {
  roster: { month: string; status: string; revision: number };
  entries: unknown[];
  covers: unknown[];
  coverage: { cells: CoverageCell[]; brandDays: unknown[] };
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

interface Conflict {
  id: string;
  severity: 'ERROR' | 'WARNING' | 'INFO';
  code: string;
  scope: { date?: string; brandId?: string; processId?: string; employeeId?: string };
  causes?: { employeeId?: string; message?: string }[];
  message?: string;
}

export function Dashboard() {
  const [loading, setLoading] = useState(true);
  const [timezone, setTimezone] = useState('Asia/Kolkata');
  const [month, setMonth] = useState<string | null>(null);
  const [data, setData] = useState<RosterSummary | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    setNotFound(false);
    try {
      const settingsRes = await apiFetch('/api/v1/settings');
      const settingsJson = settingsRes.ok ? await settingsRes.json() : null;
      const tz = settingsJson?.item?.timezone ?? 'Asia/Kolkata';
      setTimezone(tz);
      const today = todayIn(tz);
      const currentMonth = today.slice(0, 7);
      setMonth(currentMonth);

      const rosterRes = await apiFetch(`/api/v1/rosters/${currentMonth}`);
      if (rosterRes.status === 404) {
        setNotFound(true);
        setData(null);
        return;
      }
      if (!rosterRes.ok) {
        setError('Could not load the roster.');
        return;
      }
      const json = await rosterRes.json();
      setData(json as RosterSummary);
    } catch {
      setError('Network error. Check your connection and retry.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      await load();
      if (cancelled) return;
    })();
    return () => {
      cancelled = true;
    };
  }, [load]);

  if (loading) {
    return (
      <div className="p-6">
        <Spinner label="Loading dashboard" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-6">
        <EmptyState
          title="Something went wrong"
          description={error}
          action={<Button onClick={load}>Retry</Button>}
        />
      </div>
    );
  }

  const today = todayIn(timezone);
  const monthLabel = month ?? today.slice(0, 7);

  if (notFound || !data) {
    return (
      <div className="space-y-4 p-6">
        <h1 className="text-text text-2xl font-semibold">{monthLabel}</h1>
        <EmptyState
          title={`No roster for ${monthLabel} yet`}
          description="Generate a roster to start scheduling and checking coverage."
          action={<LinkButton href={`/rosters/${monthLabel}`}>Open roster</LinkButton>}
        />
        <Card>
          <CardTitle>Try this</CardTitle>
          <ol className="text-muted mt-2 list-decimal space-y-1 pl-5 text-sm">
            <li>Generate the roster for {monthLabel}.</li>
            <li>Open a conflict and read its causes.</li>
            <li>Add an approved leave for a single-resource employee.</li>
            <li>Apply a backup suggestion and resolve the conflict.</li>
          </ol>
        </Card>
      </div>
    );
  }

  const conflicts = data.conflicts ?? [];
  const errors = conflicts.filter((c) => c.severity === 'ERROR');
  const warnings = conflicts.filter((c) => c.severity === 'WARNING');
  const infos = conflicts.filter((c) => c.severity === 'INFO');
  const blocking = errors.slice(0, 5);

  const todayCells = (data.coverage?.cells ?? []).filter((cell) => cell.date === today);
  const byBrand = new Map<string, CoverageCell[]>();
  for (const cell of todayCells) {
    const list = byBrand.get(cell.brandId) ?? [];
    list.push(cell);
    byBrand.set(cell.brandId, list);
  }

  return (
    <div className="space-y-6 p-6">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-text text-2xl font-semibold">{monthLabel}</h1>
        <span className="text-muted text-sm">
          {data.roster.status} · rev {data.roster.revision}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard
          label="Errors"
          value={errors.length}
          hint="block publishing"
          tone={errors.length > 0 ? 'error' : 'neutral'}
        />
        <StatCard
          label="Warnings"
          value={warnings.length}
          hint="review"
          tone={warnings.length > 0 ? 'warn' : 'neutral'}
        />
        <StatCard label="Info" value={infos.length} hint="risk" tone="info" />
        <StatCard
          label="Days"
          value={
            data.entries.length > 0
              ? new Set(data.entries.map((e) => (e as { date: string }).date)).size
              : 0
          }
          hint="planned"
          tone="neutral"
        />
      </div>

      <Card>
        <CardTitle>Coverage on {today}</CardTitle>
        {todayCells.length === 0 ? (
          <p className="text-muted mt-2 text-sm">No coverage data for today.</p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-muted text-xs uppercase">
                  <th className="py-2 text-left">Brand</th>
                  <th className="py-2 text-left">Process</th>
                  <th className="py-2 text-right">Need</th>
                  <th className="py-2 text-right">Have</th>
                  <th className="py-2 text-left">Status</th>
                </tr>
              </thead>
              <tbody>
                {todayCells.map((cell, index) => (
                  <tr
                    key={`${cell.processId}-${cell.date}-${index}`}
                    className="border-border border-t"
                  >
                    <td className="py-2">{cell.brandId}</td>
                    <td className="py-2">{cell.processId}</td>
                    <td className="py-2 text-right tabular-nums">{cell.required}</td>
                    <td className="py-2 text-right tabular-nums">{cell.available}</td>
                    <td className="py-2">
                      <CoverageBadge status={cell.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card>
        <div className="flex items-center justify-between gap-3">
          <CardTitle>Conflicts that block publishing ({errors.length})</CardTitle>
          <Link
            href={`/rosters/${monthLabel}/conflicts`}
            className="text-primary text-sm hover:underline"
          >
            View all
          </Link>
        </div>
        {blocking.length === 0 ? (
          <p className="text-muted mt-2 text-sm">No blocking conflicts.</p>
        ) : (
          <ul className="mt-3 space-y-2">
            {blocking.map((conflict) => (
              <li key={conflict.id} className="flex items-start gap-2 text-sm">
                <SeverityBadge severity={conflict.severity} />
                <span className="text-text">
                  {conflict.scope?.brandId ?? ''} {conflict.scope?.processId ?? ''}{' '}
                  {conflict.scope?.date ?? ''} · {conflict.code}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

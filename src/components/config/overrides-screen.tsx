'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { apiFetch } from '@/lib/apiClient';
import { Banner, EmptyState, Spinner } from '@/components/ui/feedback';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Drawer } from '@/components/ui/overlay';
import { FormField } from '@/components/ui/field';
import { TextInput, NumberInput, Select } from '@/components/ui/inputs';

const WEEKDAY_LABELS: Record<number, string> = {
  1: 'Mon',
  2: 'Tue',
  3: 'Wed',
  4: 'Thu',
  5: 'Fri',
  6: 'Sat',
  7: 'Sun',
};

interface Process {
  id: string;
  brandId: string;
  name: string;
}

interface Brand {
  id: string;
  name: string;
}

interface Override {
  id: string;
  processId: string;
  scope: 'DATE' | 'WEEKDAY';
  date: string | null;
  weekday: number | null;
  operates: boolean | null;
  minStaff: number | null;
  reason: string | null;
}

interface ApiErrorShape {
  error?: { code?: string; message?: string };
}

async function readError(res: Response): Promise<string> {
  try {
    const json = (await res.json()) as ApiErrorShape;
    return json?.error?.message ?? `Request failed (${res.status})`;
  } catch {
    return `Request failed (${res.status})`;
  }
}

export function OverridesScreen() {
  const [processes, setProcesses] = useState<Process[]>([]);
  const [brands, setBrands] = useState<Brand[]>([]);
  const [overrides, setOverrides] = useState<Override[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [processFilter, setProcessFilter] = useState('');

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editing, setEditing] = useState<Override | null>(null);
  const [processId, setProcessId] = useState('');
  const [scope, setScope] = useState<'DATE' | 'WEEKDAY'>('DATE');
  const [date, setDate] = useState('');
  const [weekday, setWeekday] = useState('1');
  const [operates, setOperates] = useState<string>(''); // '' = unchanged, 'true'/'false'
  const [minStaff, setMinStaff] = useState('');
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [p, b, o] = await Promise.all([
        apiFetch('/api/v1/processes'),
        apiFetch('/api/v1/brands'),
        apiFetch('/api/v1/requirement-overrides'),
      ]);
      if (!p.ok || !b.ok || !o.ok) {
        setError('Could not load override data.');
        return;
      }
      const pj = await p.json();
      const bj = await b.json();
      const oj = await o.json();
      setProcesses(Array.isArray(pj?.items) ? pj.items : []);
      setBrands(Array.isArray(bj?.items) ? bj.items : []);
      setOverrides(Array.isArray(oj?.items) ? oj.items : []);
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

  const processName = (id: string) => processes.find((p) => p.id === id)?.name ?? '—';
  const brandNameOfProcess = (processId: string) => {
    const proc = processes.find((p) => p.id === processId);
    return proc ? (brands.find((b) => b.id === proc.brandId)?.name ?? '—') : '—';
  };

  const filteredOverrides = useMemo(() => {
    if (!processFilter) return overrides;
    return overrides.filter((o) => o.processId === processFilter);
  }, [overrides, processFilter]);

  const openNew = () => {
    setEditing(null);
    setProcessId(processes[0]?.id ?? '');
    setScope('DATE');
    setDate('');
    setWeekday('1');
    setOperates('');
    setMinStaff('');
    setReason('');
    setFormError(null);
    setDrawerOpen(true);
  };
  const openEdit = (o: Override) => {
    setEditing(o);
    setProcessId(o.processId);
    setScope(o.scope);
    setDate(o.date ?? '');
    setWeekday(o.weekday != null ? String(o.weekday) : '1');
    setOperates(o.operates == null ? '' : String(o.operates));
    setMinStaff(o.minStaff != null ? String(o.minStaff) : '');
    setReason(o.reason ?? '');
    setFormError(null);
    setDrawerOpen(true);
  };

  const save = async () => {
    setSaving(true);
    setFormError(null);
    try {
      const body: Record<string, unknown> = {
        processId,
        scope,
        date: scope === 'DATE' ? date : null,
        weekday: scope === 'WEEKDAY' ? Number(weekday) : null,
        operates: operates === '' ? null : operates === 'true',
        minStaff: minStaff.trim() === '' ? null : Number(minStaff),
        reason: reason.trim() === '' ? null : reason.trim(),
      };
      // For create, the server requires operates or minStaff; allow null operates only if minStaff provided.
      const res = editing
        ? await apiFetch(`/api/v1/requirement-overrides/${editing.id}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
          })
        : await apiFetch('/api/v1/requirement-overrides', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
          });
      if (!res.ok) {
        setFormError(await readError(res));
        return;
      }
      setDrawerOpen(false);
      await load();
    } catch {
      setFormError('Network error. Try again.');
    } finally {
      setSaving(false);
    }
  };

  const remove = async (o: Override) => {
    if (!window.confirm('Delete this override?')) return;
    const res = await apiFetch(`/api/v1/requirement-overrides/${o.id}`, { method: 'DELETE' });
    if (!res.ok) {
      alert(await readError(res));
      return;
    }
    await load();
  };

  if (loading) {
    return (
      <div className="p-6">
        <Spinner label="Loading overrides" />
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

  const processOptions = processes.map((p) => ({
    value: p.id,
    label: `${p.name} (${brands.find((b) => b.id === p.brandId)?.name ?? '—'})`,
  }));
  const operatesLabel = (v: boolean | null) => (v === null ? 'Unchanged' : v ? 'Yes' : 'No');

  return (
    <div className="space-y-6 p-6">
      <h1 className="text-text text-2xl font-semibold">Requirement overrides</h1>

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <CardTitle>Overrides</CardTitle>
          <div className="flex flex-wrap items-center gap-2">
            <Select
              id="override-process-filter"
              aria-label="Filter overrides by process"
              options={[{ value: '', label: 'All processes' }, ...processOptions]}
              value={processFilter}
              onChange={(e) => setProcessFilter(e.target.value)}
            />
            <Button size="sm" onClick={openNew}>
              New override
            </Button>
          </div>
        </div>
        {filteredOverrides.length === 0 ? (
          <div className="mt-3">
            <EmptyState title="No overrides yet" description="Add a requirement override." />
          </div>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-muted text-xs uppercase">
                  <th className="py-2 text-left">Process</th>
                  <th className="py-2 text-left">Brand</th>
                  <th className="py-2 text-left">Scope</th>
                  <th className="py-2 text-left">Date / weekday</th>
                  <th className="py-2 text-left">Operates</th>
                  <th className="py-2 text-left">Min staff</th>
                  <th className="py-2 text-left">Reason</th>
                  <th className="py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredOverrides.map((o) => (
                  <tr key={o.id} className="border-border border-t">
                    <td className="py-2">{processName(o.processId)}</td>
                    <td className="py-2">{brandNameOfProcess(o.processId)}</td>
                    <td className="py-2">
                      <Badge className="bg-bg text-muted">{o.scope}</Badge>
                    </td>
                    <td className="py-2">
                      {o.scope === 'DATE' ? o.date : (WEEKDAY_LABELS[o.weekday ?? 1] ?? '')}
                    </td>
                    <td className="py-2">{operatesLabel(o.operates)}</td>
                    <td className="py-2">{o.minStaff ?? '—'}</td>
                    <td className="text-muted py-2">{o.reason ?? '—'}</td>
                    <td className="py-2 text-right">
                      <div className="flex justify-end gap-2">
                        <Button size="sm" variant="secondary" onClick={() => openEdit(o)}>
                          Edit
                        </Button>
                        <Button size="sm" variant="danger" onClick={() => remove(o)}>
                          Delete
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Drawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title={editing ? 'Edit override' : 'New override'}
        footer={
          <>
            <Button variant="secondary" onClick={() => setDrawerOpen(false)}>
              Cancel
            </Button>
            <Button onClick={save} loading={saving}>
              Save
            </Button>
          </>
        }
      >
        {formError ? (
          <div className="mb-3">
            <Banner>{formError}</Banner>
          </div>
        ) : null}
        <div className="space-y-4">
          <FormField id="ov-process" label="Process" required>
            {(props) => (
              <Select
                {...props}
                options={processOptions}
                value={processId}
                onChange={(e) => setProcessId(e.target.value)}
              />
            )}
          </FormField>
          <FormField id="ov-scope" label="Scope" required>
            {(props) => (
              <Select
                {...props}
                options={[
                  { value: 'DATE', label: 'Date' },
                  { value: 'WEEKDAY', label: 'Weekday' },
                ]}
                value={scope}
                onChange={(e) => setScope(e.target.value as 'DATE' | 'WEEKDAY')}
              />
            )}
          </FormField>
          {scope === 'DATE' ? (
            <FormField id="ov-date" label="Date" required hint="YYYY-MM-DD">
              {(props) => (
                <TextInput {...props} value={date} onChange={(e) => setDate(e.target.value)} />
              )}
            </FormField>
          ) : (
            <FormField id="ov-weekday" label="Weekday" required>
              {(props) => (
                <Select
                  {...props}
                  options={[1, 2, 3, 4, 5, 6, 7].map((w) => ({
                    value: String(w),
                    label: WEEKDAY_LABELS[w] ?? '',
                  }))}
                  value={weekday}
                  onChange={(e) => setWeekday(e.target.value)}
                />
              )}
            </FormField>
          )}
          <FormField id="ov-operates" label="Operates" hint="Unchanged keeps the calendar default">
            {(props) => (
              <Select
                {...props}
                options={[
                  { value: '', label: 'Unchanged' },
                  { value: 'true', label: 'Yes' },
                  { value: 'false', label: 'No' },
                ]}
                value={operates}
                onChange={(e) => setOperates(e.target.value)}
              />
            )}
          </FormField>
          <FormField id="ov-minstaff" label="Minimum staff" hint="Optional">
            {(props) => (
              <NumberInput
                {...props}
                value={minStaff}
                onChange={(e) => setMinStaff(e.target.value)}
                min={0}
              />
            )}
          </FormField>
          <FormField id="ov-reason" label="Reason">
            {(props) => (
              <TextInput {...props} value={reason} onChange={(e) => setReason(e.target.value)} />
            )}
          </FormField>
        </div>
      </Drawer>
    </div>
  );
}

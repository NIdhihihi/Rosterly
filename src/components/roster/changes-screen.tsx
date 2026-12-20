'use client';

import { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '@/lib/apiClient';
import { Button } from '@/components/ui/button';
import { Card, CardTitle, StatCard } from '@/components/ui/card';
import { Alert, Spinner } from '@/components/ui/feedback';
import { DateInput, Select } from '@/components/ui/inputs';

interface Employee {
  id: string;
  fullName: string;
  employeeCode: string;
  isActive: boolean;
}

export function ChangesScreen({ month }: { month: string }) {
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [employeeId, setEmployeeId] = useState('');
  const [startDate, setStartDate] = useState(`${month}-01`);
  const [endDate, setEndDate] = useState(`${month}-01`);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [previewed, setPreviewed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [impact, setImpact] = useState<unknown>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response = await apiFetch('/api/v1/employees');
      if (response.ok) {
        const json = (await response.json()) as { items: Employee[] };
        const active = (json.items ?? []).filter((employee) => employee.isActive);
        setEmployees(active);
        setEmployeeId((current) => current || active[0]?.id || '');
      }
    } catch {
      setError('Network error. Check your connection and retry.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  const preview = async () => {
    setError(null);
    setPreviewed(false);
    setImpact(null);
    if (!employeeId || !startDate || !endDate) {
      setError('Choose an employee and date range.');
      return;
    }
    try {
      const response = await apiFetch('/api/v1/impact-preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          month,
          change: {
            type: 'LEAVE_ADD',
            payload: {
              employeeId,
              startDate,
              endDate,
              status: 'APPROVED',
              reason: null,
            },
          },
        }),
      });
      if (!response.ok) {
        const json = (await response.json().catch(() => null)) as {
          error?: { message?: string };
        } | null;
        setError(json?.error?.message ?? 'Could not preview the change.');
        return;
      }
      setImpact(await response.json());
      setPreviewed(true);
    } catch {
      setError('Network error. Try again.');
    }
  };

  const save = async () => {
    if (!previewed) return;
    setSaving(true);
    setError(null);
    try {
      const response = await apiFetch('/api/v1/leaves', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          employeeId,
          startDate,
          endDate,
          status: 'APPROVED',
          reason: null,
        }),
      });
      if (!response.ok) {
        const json = (await response.json().catch(() => null)) as {
          error?: { message?: string };
        } | null;
        setError(json?.error?.message ?? 'Could not save the change.');
        return;
      }
      setPreviewed(false);
      setImpact({ saved: true });
    } catch {
      setError('Network error. Try again.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="p-6">
        <Spinner label="Loading change lab" />
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-4 p-4 md:grid-cols-2 md:p-6">
      <Card>
        <CardTitle>Pick a change</CardTitle>
        {error ? (
          <Alert tone="error" title="Change not completed">
            {error}
          </Alert>
        ) : null}
        <div className="mt-3 space-y-3">
          <Select
            id="change-employee"
            aria-label="Employee"
            value={employeeId}
            onChange={(event) => {
              setEmployeeId(event.target.value);
              setPreviewed(false);
            }}
            options={employees.map((employee) => ({
              value: employee.id,
              label: `${employee.fullName} · ${employee.employeeCode}`,
            }))}
          />
          <div className="grid grid-cols-2 gap-3">
            <label className="text-text text-sm">
              From
              <DateInput
                id="change-from"
                value={startDate}
                min={`${month}-01`}
                max={`${month}-31`}
                onChange={(event) => {
                  setStartDate(event.target.value);
                  setPreviewed(false);
                }}
              />
            </label>
            <label className="text-text text-sm">
              To
              <DateInput
                id="change-to"
                value={endDate}
                min={`${month}-01`}
                max={`${month}-31`}
                onChange={(event) => {
                  setEndDate(event.target.value);
                  setPreviewed(false);
                }}
              />
            </label>
          </div>
          <Button onClick={preview}>Preview</Button>
        </div>
      </Card>

      <Card>
        <CardTitle>Impact preview</CardTitle>
        {!previewed && !(impact as { saved?: boolean } | null)?.saved ? (
          <p className="text-muted mt-3 text-sm">Preview a change before saving.</p>
        ) : (impact as { saved?: boolean } | null)?.saved ? (
          <Alert tone="success" title="Leave saved">
            The roster is now DRAFT.
          </Alert>
        ) : (
          <div className="mt-3">
            <StatCard label="Impact" value="Preview ready" tone="info" />
            <pre className="border-border bg-bg mt-3 max-h-64 overflow-auto rounded-[4px] border p-3 text-xs">
              {JSON.stringify(impact, null, 2)}
            </pre>
            <Button className="mt-3" onClick={save} loading={saving} disabled={!previewed}>
              Save approved leave
            </Button>
          </div>
        )}
      </Card>
    </div>
  );
}

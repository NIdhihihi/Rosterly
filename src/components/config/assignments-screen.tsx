'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { apiFetch } from '@/lib/apiClient';
import { Banner, EmptyState, Spinner } from '@/components/ui/feedback';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Drawer } from '@/components/ui/overlay';
import { FormField } from '@/components/ui/field';
import { NumberInput, Select, Toggle } from '@/components/ui/inputs';

interface Employee {
  id: string;
  fullName: string;
  employeeCode: string;
  podId: string | null;
  isActive: boolean;
}

interface Pod {
  id: string;
  name: string;
}

interface Brand {
  id: string;
  name: string;
}

interface Process {
  id: string;
  brandId: string;
  name: string;
  isActive: boolean;
}

interface Assignment {
  id: string;
  employeeId: string;
  processId: string;
  allocationPercent: number;
  isBackupOnly: boolean;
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

export function AssignmentsScreen() {
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [pods, setPods] = useState<Pod[]>([]);
  const [brands, setBrands] = useState<Brand[]>([]);
  const [processes, setProcesses] = useState<Process[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [brandFilter, setBrandFilter] = useState('');
  const [podFilter, setPodFilter] = useState('');

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editing, setEditing] = useState<Assignment | null>(null);
  const [employeeId, setEmployeeId] = useState('');
  const [processId, setProcessId] = useState('');
  const [allocation, setAllocation] = useState('50');
  const [backupOnly, setBackupOnly] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [e, p, b, pr, a] = await Promise.all([
        apiFetch('/api/v1/employees'),
        apiFetch('/api/v1/pods'),
        apiFetch('/api/v1/brands'),
        apiFetch('/api/v1/processes'),
        apiFetch('/api/v1/assignments'),
      ]);
      if (!e.ok || !p.ok || !b.ok || !pr.ok || !a.ok) {
        setError('Could not load assignment data.');
        return;
      }
      const ej = await e.json();
      const pj = await p.json();
      const bj = await b.json();
      const prj = await pr.json();
      const aj = await a.json();
      setEmployees(Array.isArray(ej?.items) ? ej.items : []);
      setPods(Array.isArray(pj?.items) ? pj.items : []);
      setBrands(Array.isArray(bj?.items) ? bj.items : []);
      setProcesses(Array.isArray(prj?.items) ? prj.items : []);
      setAssignments(Array.isArray(aj?.items) ? aj.items : []);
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

  const employeeName = (id: string) => employees.find((e) => e.id === id)?.fullName ?? '—';
  const processName = (id: string) => processes.find((p) => p.id === id)?.name ?? '—';
  const brandNameOfProcess = (processId: string) => {
    const proc = processes.find((p) => p.id === processId);
    return proc ? (brands.find((b) => b.id === proc.brandId)?.name ?? '—') : '—';
  };
  const podNameOfEmployee = (employeeId: string) => {
    const emp = employees.find((e) => e.id === employeeId);
    return emp?.podId ? (pods.find((p) => p.id === emp.podId)?.name ?? '—') : '—';
  };

  const filteredAssignments = useMemo(() => {
    return assignments.filter((a) => {
      const proc = processes.find((p) => p.id === a.processId);
      const emp = employees.find((e) => e.id === a.employeeId);
      if (brandFilter && proc?.brandId !== brandFilter) return false;
      if (podFilter && emp?.podId !== podFilter) return false;
      return true;
    });
  }, [assignments, processes, employees, brandFilter, podFilter]);

  // live hint: overlapping allocations for the selected employee
  const overlapHint = useMemo(() => {
    if (!employeeId) return null;
    const others = assignments.filter((a) => a.employeeId === employeeId && a.id !== editing?.id);
    const total =
      others.reduce((sum, a) => sum + a.allocationPercent, 0) + (Number(allocation) || 0);
    if (total > 100) {
      return `Overlapping allocations for this employee total ${total}% (over 100%).`;
    }
    return null;
  }, [employeeId, assignments, editing, allocation]);

  const openNew = () => {
    setEditing(null);
    setEmployeeId(employees[0]?.id ?? '');
    setProcessId(processes[0]?.id ?? '');
    setAllocation('50');
    setBackupOnly(false);
    setFormError(null);
    setDrawerOpen(true);
  };

  const openEdit = (a: Assignment) => {
    setEditing(a);
    setEmployeeId(a.employeeId);
    setProcessId(a.processId);
    setAllocation(String(a.allocationPercent));
    setBackupOnly(a.isBackupOnly);
    setFormError(null);
    setDrawerOpen(true);
  };

  const save = async () => {
    setSaving(true);
    setFormError(null);
    try {
      const body = {
        employeeId,
        processId,
        allocationPercent: Number(allocation),
        isBackupOnly: backupOnly,
      };
      const res = editing
        ? await apiFetch(`/api/v1/assignments/${editing.id}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
          })
        : await apiFetch('/api/v1/assignments', {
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

  const remove = async (a: Assignment) => {
    if (!window.confirm('Remove this assignment?')) return;
    const res = await apiFetch(`/api/v1/assignments/${a.id}`, { method: 'DELETE' });
    if (!res.ok) {
      alert(await readError(res));
      return;
    }
    await load();
  };

  if (loading) {
    return (
      <div className="p-6">
        <Spinner label="Loading assignments" />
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

  const employeeOptions = employees
    .filter((e) => e.isActive)
    .map((e) => ({ value: e.id, label: `${e.employeeCode} — ${e.fullName}` }));
  const processOptions = processes
    .filter((p) => p.isActive)
    .map((p) => ({ value: p.id, label: `${p.name} (${brandNameOfProcess(p.id)})` }));

  return (
    <div className="space-y-6 p-6">
      <h1 className="text-text text-2xl font-semibold">Assignments</h1>

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <CardTitle>Assignments</CardTitle>
          <div className="flex flex-wrap items-center gap-2">
            <Select
              id="brand-filter"
              aria-label="Filter assignments by brand"
              options={[
                { value: '', label: 'All brands' },
                ...brands.map((b) => ({ value: b.id, label: b.name })),
              ]}
              value={brandFilter}
              onChange={(e) => setBrandFilter(e.target.value)}
            />
            <Select
              id="pod-filter"
              aria-label="Filter assignments by pod"
              options={[
                { value: '', label: 'All pods' },
                ...pods.map((p) => ({ value: p.id, label: p.name })),
              ]}
              value={podFilter}
              onChange={(e) => setPodFilter(e.target.value)}
            />
            <Button size="sm" onClick={openNew}>
              New assignment
            </Button>
          </div>
        </div>
        {filteredAssignments.length === 0 ? (
          <div className="mt-3">
            <EmptyState title="No assignments yet" description="Assign an employee to a process." />
          </div>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-muted text-xs uppercase">
                  <th className="py-2 text-left">Employee</th>
                  <th className="py-2 text-left">Pod</th>
                  <th className="py-2 text-left">Process</th>
                  <th className="py-2 text-left">Brand</th>
                  <th className="py-2 text-left">Allocation</th>
                  <th className="py-2 text-left">Backup only</th>
                  <th className="py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredAssignments.map((a) => (
                  <tr key={a.id} className="border-border border-t">
                    <td className="py-2">{employeeName(a.employeeId)}</td>
                    <td className="py-2">{podNameOfEmployee(a.employeeId)}</td>
                    <td className="py-2">{processName(a.processId)}</td>
                    <td className="py-2">{brandNameOfProcess(a.processId)}</td>
                    <td className="py-2 tabular-nums">{a.allocationPercent}%</td>
                    <td className="py-2">
                      {a.isBackupOnly ? (
                        <Badge className="bg-info-bg text-info">Backup only</Badge>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="py-2 text-right">
                      <div className="flex justify-end gap-2">
                        <Button size="sm" variant="secondary" onClick={() => openEdit(a)}>
                          Edit
                        </Button>
                        <Button size="sm" variant="danger" onClick={() => remove(a)}>
                          Remove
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
        title={editing ? 'Edit assignment' : 'New assignment'}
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
        {overlapHint ? (
          <div className="mb-3">
            <Banner>{overlapHint}</Banner>
          </div>
        ) : null}
        <div className="space-y-4">
          <FormField id="asg-employee" label="Employee" required>
            {(props) => (
              <Select
                {...props}
                options={employeeOptions}
                value={employeeId}
                onChange={(e) => setEmployeeId(e.target.value)}
              />
            )}
          </FormField>
          <FormField id="asg-process" label="Process" required>
            {(props) => (
              <Select
                {...props}
                options={processOptions}
                value={processId}
                onChange={(e) => setProcessId(e.target.value)}
              />
            )}
          </FormField>
          <FormField id="asg-allocation" label="Allocation %" required>
            {(props) => (
              <NumberInput
                {...props}
                value={allocation}
                onChange={(e) => setAllocation(e.target.value)}
                min={0}
                max={100}
              />
            )}
          </FormField>
          <Toggle
            id="asg-backup"
            label="Backup only"
            checked={backupOnly}
            onChange={(e) => setBackupOnly(e.target.checked)}
          />
        </div>
      </Drawer>
    </div>
  );
}

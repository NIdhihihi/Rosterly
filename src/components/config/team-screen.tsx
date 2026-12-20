'use client';

import { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '@/lib/apiClient';
import { Banner, EmptyState, Spinner } from '@/components/ui/feedback';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Drawer } from '@/components/ui/overlay';
import { ConfirmDialog } from '@/components/ui/overlay';
import { FormField } from '@/components/ui/field';
import { TextInput, NumberInput, Select, Toggle } from '@/components/ui/inputs';
import { WeekdaySelect } from '@/components/ui/inputs';

const WEEKDAY_LABELS: Record<number, string> = {
  1: 'Mon',
  2: 'Tue',
  3: 'Wed',
  4: 'Thu',
  5: 'Fri',
  6: 'Sat',
  7: 'Sun',
};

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
  weeklyOffPolicy: 'FIXED_DAYS' | 'FLEXIBLE';
  fixedWeeklyOffWeekdays: number[];
  weeklyOffsPerWeek: number | null;
  preferredWeeklyOffWeekdays: number[];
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

export function TeamScreen() {
  const [pods, setPods] = useState<Pod[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [podDrawerOpen, setPodDrawerOpen] = useState(false);
  const [editingPod, setEditingPod] = useState<Pod | null>(null);
  const [podName, setPodName] = useState('');
  const [podLead, setPodLead] = useState('');
  const [podActive, setPodActive] = useState(true);
  const [podSaving, setPodSaving] = useState(false);
  const [podError, setPodError] = useState<string | null>(null);

  const [empDrawerOpen, setEmpDrawerOpen] = useState(false);
  const [editingEmployee, setEditingEmployee] = useState<Employee | null>(null);
  const [empFullName, setEmpFullName] = useState('');
  const [empCode, setEmpCode] = useState('');
  const [empPod, setEmpPod] = useState('');
  const [empActive, setEmpActive] = useState(true);
  const [empPolicy, setEmpPolicy] = useState<'FIXED_DAYS' | 'FLEXIBLE'>('FLEXIBLE');
  const [empFixedDays, setEmpFixedDays] = useState<number[]>([]);
  const [empPreferredDays, setEmpPreferredDays] = useState<number[]>([]);
  const [empQuota, setEmpQuota] = useState('');
  const [empSaving, setEmpSaving] = useState(false);
  const [empError, setEmpError] = useState<string | null>(null);

  const [deactivating, setDeactivating] = useState<Employee | null>(null);
  const [deactivateLoading, setDeactivateLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [podsRes, empsRes, assignsRes] = await Promise.all([
        apiFetch('/api/v1/pods'),
        apiFetch('/api/v1/employees'),
        apiFetch('/api/v1/assignments'),
      ]);
      if (!podsRes.ok || !empsRes.ok || !assignsRes.ok) {
        setError('Could not load team data.');
        return;
      }
      const podsJson = await podsRes.json();
      const empsJson = await empsRes.json();
      const assignsJson = await assignsRes.json();
      setPods(Array.isArray(podsJson?.items) ? podsJson.items : []);
      setEmployees(Array.isArray(empsJson?.items) ? empsJson.items : []);
      setAssignments(Array.isArray(assignsJson?.items) ? assignsJson.items : []);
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

  const employeeName = useCallback(
    (id: string | null) => employees.find((e) => e.id === id)?.fullName ?? '—',
    [employees],
  );

  const assignmentsFor = (employeeId: string) =>
    assignments.filter((a) => a.employeeId === employeeId);

  const employeeBadge = (employeeId: string): string | null => {
    const list = assignmentsFor(employeeId);
    if (list.length === 0) return 'No assignment';
    if (list.every((a) => a.isBackupOnly)) return 'Backup only';
    return null;
  };

  const podNameOf = (id: string | null) =>
    id ? (pods.find((p) => p.id === id)?.name ?? '—') : '—';

  const openNewPod = () => {
    setEditingPod(null);
    setPodName('');
    setPodLead('');
    setPodActive(true);
    setPodError(null);
    setPodDrawerOpen(true);
  };

  const openEditPod = (pod: Pod) => {
    setEditingPod(pod);
    setPodName(pod.name);
    setPodLead(pod.leadEmployeeId ?? '');
    setPodActive(pod.isActive);
    setPodError(null);
    setPodDrawerOpen(true);
  };

  const savePod = async () => {
    setPodSaving(true);
    setPodError(null);
    try {
      const body = { name: podName.trim(), leadEmployeeId: podLead || null, isActive: podActive };
      const res = editingPod
        ? await apiFetch(`/api/v1/pods/${editingPod.id}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
          })
        : await apiFetch('/api/v1/pods', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
          });
      if (!res.ok) {
        setPodError(await readError(res));
        return;
      }
      setPodDrawerOpen(false);
      await load();
    } catch {
      setPodError('Network error. Try again.');
    } finally {
      setPodSaving(false);
    }
  };

  const deletePod = async (pod: Pod) => {
    if (!window.confirm(`Delete pod "${pod.name}"? This only works if nothing references it.`))
      return;
    const res = await apiFetch(`/api/v1/pods/${pod.id}`, { method: 'DELETE' });
    if (!res.ok) {
      alert(await readError(res));
      return;
    }
    await load();
  };

  const openNewEmployee = () => {
    setEditingEmployee(null);
    setEmpFullName('');
    setEmpCode('');
    setEmpPod('');
    setEmpActive(true);
    setEmpPolicy('FLEXIBLE');
    setEmpFixedDays([]);
    setEmpPreferredDays([]);
    setEmpQuota('');
    setEmpError(null);
    setEmpDrawerOpen(true);
  };

  const openEditEmployee = (emp: Employee) => {
    setEditingEmployee(emp);
    setEmpFullName(emp.fullName);
    setEmpCode(emp.employeeCode);
    setEmpPod(emp.podId ?? '');
    setEmpActive(emp.isActive);
    setEmpPolicy(emp.weeklyOffPolicy);
    setEmpFixedDays(emp.fixedWeeklyOffWeekdays);
    setEmpPreferredDays(emp.preferredWeeklyOffWeekdays);
    setEmpQuota(emp.weeklyOffsPerWeek === null ? '' : String(emp.weeklyOffsPerWeek));
    setEmpError(null);
    setEmpDrawerOpen(true);
  };

  const saveEmployee = async () => {
    setEmpSaving(true);
    setEmpError(null);
    try {
      const body: Record<string, unknown> = {
        fullName: empFullName.trim(),
        employeeCode: empCode.trim(),
        podId: empPod || null,
        isActive: empActive,
        weeklyOffPolicy: empPolicy,
        fixedWeeklyOffWeekdays: empPolicy === 'FIXED_DAYS' ? empFixedDays : [],
        preferredWeeklyOffWeekdays: empPolicy === 'FLEXIBLE' ? empPreferredDays : [],
        weeklyOffsPerWeek:
          empPolicy === 'FLEXIBLE' && empQuota.trim() !== '' ? Number(empQuota) : null,
      };
      const res = editingEmployee
        ? await apiFetch(`/api/v1/employees/${editingEmployee.id}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
          })
        : await apiFetch('/api/v1/employees', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
          });
      if (!res.ok) {
        setEmpError(await readError(res));
        return;
      }
      setEmpDrawerOpen(false);
      await load();
    } catch {
      setEmpError('Network error. Try again.');
    } finally {
      setEmpSaving(false);
    }
  };

  const requestDeactivate = (emp: Employee) => {
    setDeactivating(emp);
  };

  const confirmDeactivate = async () => {
    if (!deactivating) return;
    setDeactivateLoading(true);
    try {
      const res = await apiFetch(`/api/v1/employees/${deactivating.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isActive: false }),
      });
      if (!res.ok) {
        alert(await readError(res));
        return;
      }
      setDeactivating(null);
      await load();
    } catch {
      alert('Network error. Try again.');
    } finally {
      setDeactivateLoading(false);
    }
  };

  const podLeadOptions = [
    { value: '', label: 'No lead' },
    ...employees.filter((e) => e.isActive).map((e) => ({ value: e.id, label: e.fullName })),
  ];

  if (loading) {
    return (
      <div className="p-6">
        <Spinner label="Loading team" />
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

  return (
    <div className="space-y-6 p-6">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-text text-2xl font-semibold">Team and pods</h1>
      </div>

      <Card>
        <div className="flex items-center justify-between gap-3">
          <CardTitle>Pods</CardTitle>
          <Button size="sm" onClick={openNewPod}>
            New pod
          </Button>
        </div>
        {pods.length === 0 ? (
          <div className="mt-3">
            <EmptyState title="No pods yet" description="Create a pod to group employees." />
          </div>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-muted text-xs uppercase">
                  <th className="py-2 text-left">Name</th>
                  <th className="py-2 text-left">Lead</th>
                  <th className="py-2 text-left">Status</th>
                  <th className="py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {pods.map((pod) => (
                  <tr key={pod.id} className="border-border border-t">
                    <td className="py-2">{pod.name}</td>
                    <td className="py-2">{employeeName(pod.leadEmployeeId)}</td>
                    <td className="py-2">
                      <Badge className={pod.isActive ? 'bg-ok-bg text-ok' : 'bg-bg text-muted'}>
                        {pod.isActive ? 'Active' : 'Inactive'}
                      </Badge>
                    </td>
                    <td className="py-2 text-right">
                      <div className="flex justify-end gap-2">
                        <Button size="sm" variant="secondary" onClick={() => openEditPod(pod)}>
                          Edit
                        </Button>
                        <Button size="sm" variant="danger" onClick={() => deletePod(pod)}>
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

      <Card>
        <div className="flex items-center justify-between gap-3">
          <CardTitle>Employees</CardTitle>
          <Button size="sm" onClick={openNewEmployee}>
            New employee
          </Button>
        </div>
        {employees.length === 0 ? (
          <div className="mt-3">
            <EmptyState
              title="No employees yet"
              description="Add an employee to start scheduling."
            />
          </div>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-muted text-xs uppercase">
                  <th className="py-2 text-left">Code</th>
                  <th className="py-2 text-left">Name</th>
                  <th className="py-2 text-left">Pod</th>
                  <th className="py-2 text-left">Policy</th>
                  <th className="py-2 text-left">Days</th>
                  <th className="py-2 text-left">Quota</th>
                  <th className="py-2 text-left">Status</th>
                  <th className="py-2 text-left">Tags</th>
                  <th className="py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {employees.map((emp) => {
                  const badge = employeeBadge(emp.id);
                  return (
                    <tr key={emp.id} className="border-border border-t">
                      <td className="py-2 tabular-nums">{emp.employeeCode}</td>
                      <td className="py-2">{emp.fullName}</td>
                      <td className="py-2">{podNameOf(emp.podId)}</td>
                      <td className="py-2">
                        {emp.weeklyOffPolicy === 'FIXED_DAYS' ? 'Fixed' : 'Flexible'}
                      </td>
                      <td className="py-2 text-xs">
                        {emp.weeklyOffPolicy === 'FIXED_DAYS'
                          ? emp.fixedWeeklyOffWeekdays.map((d) => WEEKDAY_LABELS[d]).join(', ') ||
                            '—'
                          : emp.preferredWeeklyOffWeekdays
                              .map((d) => WEEKDAY_LABELS[d])
                              .join(', ') || '—'}
                      </td>
                      <td className="py-2 tabular-nums">
                        {emp.weeklyOffsPerWeek === null ? 'default' : emp.weeklyOffsPerWeek}
                      </td>
                      <td className="py-2">
                        <Badge className={emp.isActive ? 'bg-ok-bg text-ok' : 'bg-bg text-muted'}>
                          {emp.isActive ? 'Active' : 'Inactive'}
                        </Badge>
                      </td>
                      <td className="py-2">
                        {badge ? <Badge className="bg-info-bg text-info">{badge}</Badge> : null}
                      </td>
                      <td className="py-2 text-right">
                        <div className="flex justify-end gap-2">
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => openEditEmployee(emp)}
                          >
                            Edit
                          </Button>
                          {emp.isActive ? (
                            <Button
                              size="sm"
                              variant="danger"
                              onClick={() => requestDeactivate(emp)}
                            >
                              Deactivate
                            </Button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Drawer
        open={podDrawerOpen}
        onClose={() => setPodDrawerOpen(false)}
        title={editingPod ? 'Edit pod' : 'New pod'}
        footer={
          <>
            <Button variant="secondary" onClick={() => setPodDrawerOpen(false)}>
              Cancel
            </Button>
            <Button onClick={savePod} loading={podSaving}>
              Save
            </Button>
          </>
        }
      >
        {podError ? (
          <div className="mb-3">
            <Banner>{podError}</Banner>
          </div>
        ) : null}
        <div className="space-y-4">
          <FormField id="pod-name" label="Name" required>
            {(props) => (
              <TextInput {...props} value={podName} onChange={(e) => setPodName(e.target.value)} />
            )}
          </FormField>
          <FormField id="pod-lead" label="Lead employee">
            {(props) => (
              <Select
                {...props}
                options={podLeadOptions}
                value={podLead}
                onChange={(e) => setPodLead(e.target.value)}
              />
            )}
          </FormField>
          <Toggle
            id="pod-active"
            label="Active"
            checked={podActive}
            onChange={(e) => setPodActive(e.target.checked)}
          />
        </div>
      </Drawer>

      <Drawer
        open={empDrawerOpen}
        onClose={() => setEmpDrawerOpen(false)}
        title={editingEmployee ? 'Edit employee' : 'New employee'}
        footer={
          <>
            <Button variant="secondary" onClick={() => setEmpDrawerOpen(false)}>
              Cancel
            </Button>
            <Button onClick={saveEmployee} loading={empSaving}>
              Save
            </Button>
          </>
        }
      >
        {empError ? (
          <div className="mb-3">
            <Banner>{empError}</Banner>
          </div>
        ) : null}
        <div className="space-y-4">
          <FormField id="emp-name" label="Full name" required>
            {(props) => (
              <TextInput
                {...props}
                value={empFullName}
                onChange={(e) => setEmpFullName(e.target.value)}
              />
            )}
          </FormField>
          <FormField id="emp-code" label="Employee code" required>
            {(props) => (
              <TextInput {...props} value={empCode} onChange={(e) => setEmpCode(e.target.value)} />
            )}
          </FormField>
          <FormField id="emp-pod" label="Pod">
            {(props) => (
              <Select
                {...props}
                options={[
                  { value: '', label: 'No pod' },
                  ...pods.map((p) => ({ value: p.id, label: p.name })),
                ]}
                value={empPod}
                onChange={(e) => setEmpPod(e.target.value)}
              />
            )}
          </FormField>
          <Toggle
            id="emp-active"
            label="Active"
            checked={empActive}
            onChange={(e) => setEmpActive(e.target.checked)}
          />
          <div className="space-y-2">
            <p className="text-text text-[13px] font-medium">Weekly-off policy</p>
            <div className="flex gap-3">
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="radio"
                  name="policy"
                  value="FIXED_DAYS"
                  checked={empPolicy === 'FIXED_DAYS'}
                  onChange={() => setEmpPolicy('FIXED_DAYS')}
                />
                Fixed days
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="radio"
                  name="policy"
                  value="FLEXIBLE"
                  checked={empPolicy === 'FLEXIBLE'}
                  onChange={() => setEmpPolicy('FLEXIBLE')}
                />
                Flexible
              </label>
            </div>
          </div>
          {empPolicy === 'FIXED_DAYS' ? (
            <FormField id="emp-fixed" label="Fixed weekly off days">
              {(props) => (
                <WeekdaySelect
                  {...props}
                  value={empFixedDays}
                  onChange={setEmpFixedDays}
                  labels={WEEKDAY_LABELS}
                />
              )}
            </FormField>
          ) : (
            <>
              <FormField id="emp-preferred" label="Preferred weekly off days">
                {(props) => (
                  <WeekdaySelect
                    {...props}
                    value={empPreferredDays}
                    onChange={setEmpPreferredDays}
                    labels={WEEKDAY_LABELS}
                  />
                )}
              </FormField>
              <FormField
                id="emp-quota"
                label="Weekly offs per week"
                hint="Blank uses the default from settings"
              >
                {(props) => (
                  <NumberInput
                    {...props}
                    value={empQuota}
                    onChange={(e) => setEmpQuota(e.target.value)}
                    min={0}
                    max={7}
                  />
                )}
              </FormField>
            </>
          )}
        </div>
      </Drawer>

      <ConfirmDialog
        open={deactivating !== null}
        onClose={() => setDeactivating(null)}
        onConfirm={confirmDeactivate}
        title="Deactivate employee"
        description={
          deactivating
            ? `${deactivating.fullName} will be removed from rosters and affected rosters will return to DRAFT.`
            : ''
        }
        confirmLabel="Deactivate"
        danger
        loading={deactivateLoading}
      />
    </div>
  );
}

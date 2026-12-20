'use client';

import { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '@/lib/apiClient';
import { Banner, EmptyState, Spinner } from '@/components/ui/feedback';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Drawer } from '@/components/ui/overlay';
import { FormField } from '@/components/ui/field';
import { TextInput, Select } from '@/components/ui/inputs';

interface Employee {
  id: string;
  fullName: string;
  employeeCode: string;
  isActive: boolean;
}

interface Leave {
  id: string;
  employeeId: string;
  startDate: string;
  endDate: string;
  status: 'REQUESTED' | 'APPROVED' | 'REJECTED' | 'CANCELLED';
  reason: string | null;
}

interface CompOff {
  id: string;
  employeeId: string;
  date: string;
  status: 'REQUESTED' | 'APPROVED' | 'REJECTED' | 'CANCELLED';
  reason: string | null;
}

interface Unavailability {
  id: string;
  employeeId: string;
  date: string;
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

type Tab = 'leaves' | 'compoffs' | 'unavail';

export function AvailabilityScreen() {
  const [tab, setTab] = useState<Tab>('leaves');
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [leaves, setLeaves] = useState<Leave[]>([]);
  const [compoffs, setCompoffs] = useState<CompOff[]>([]);
  const [unavail, setUnavail] = useState<Unavailability[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [banner, setBanner] = useState<string | null>(null);

  // leave form
  const [leaveDrawer, setLeaveDrawer] = useState(false);
  const [editingLeave, setEditingLeave] = useState<Leave | null>(null);
  const [leaveEmployee, setLeaveEmployee] = useState('');
  const [leaveStart, setLeaveStart] = useState('');
  const [leaveEnd, setLeaveEnd] = useState('');
  const [leaveStatus, setLeaveStatus] = useState('REQUESTED');
  const [leaveReason, setLeaveReason] = useState('');
  const [leaveSaving, setLeaveSaving] = useState(false);
  const [leaveError, setLeaveError] = useState<string | null>(null);
  const [leavePreview, setLeavePreview] = useState<string | null>(null);

  // comp-off form
  const [compDrawer, setCompDrawer] = useState(false);
  const [editingComp, setEditingComp] = useState<CompOff | null>(null);
  const [compEmployee, setCompEmployee] = useState('');
  const [compDate, setCompDate] = useState('');
  const [compStatus, setCompStatus] = useState('REQUESTED');
  const [compReason, setCompReason] = useState('');
  const [compSaving, setCompSaving] = useState(false);
  const [compError, setCompError] = useState<string | null>(null);

  // unavailability form
  const [unavailDrawer, setUnavailDrawer] = useState(false);
  const [editingUnavail, setEditingUnavail] = useState<Unavailability | null>(null);
  const [unavailEmployee, setUnavailEmployee] = useState('');
  const [unavailDate, setUnavailDate] = useState('');
  const [unavailReason, setUnavailReason] = useState('');
  const [unavailSaving, setUnavailSaving] = useState(false);
  const [unavailError, setUnavailError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [e, l, c, u] = await Promise.all([
        apiFetch('/api/v1/employees'),
        apiFetch('/api/v1/leaves'),
        apiFetch('/api/v1/comp-offs'),
        apiFetch('/api/v1/unavailability'),
      ]);
      if (!e.ok || !l.ok || !c.ok || !u.ok) {
        setError('Could not load availability data.');
        return;
      }
      const ej = await e.json();
      const lj = await l.json();
      const cj = await c.json();
      const uj = await u.json();
      setEmployees(Array.isArray(ej?.items) ? ej.items : []);
      setLeaves(Array.isArray(lj?.items) ? lj.items : []);
      setCompoffs(Array.isArray(cj?.items) ? cj.items : []);
      setUnavail(Array.isArray(uj?.items) ? uj.items : []);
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

  const empName = (id: string) => employees.find((e) => e.id === id)?.fullName ?? '—';
  const empOptions = employees
    .filter((e) => e.isActive)
    .map((e) => ({ value: e.id, label: `${e.employeeCode} — ${e.fullName}` }));
  const statusOptions = [
    { value: 'REQUESTED', label: 'Requested' },
    { value: 'APPROVED', label: 'Approved' },
    { value: 'REJECTED', label: 'Rejected' },
    { value: 'CANCELLED', label: 'Cancelled' },
  ];

  // leave handlers
  const openNewLeave = () => {
    setEditingLeave(null);
    setLeaveEmployee(employees[0]?.id ?? '');
    setLeaveStart('');
    setLeaveEnd('');
    setLeaveStatus('REQUESTED');
    setLeaveReason('');
    setLeaveError(null);
    setLeavePreview(null);
    setLeaveDrawer(true);
  };
  const openEditLeave = (l: Leave) => {
    setEditingLeave(l);
    setLeaveEmployee(l.employeeId);
    setLeaveStart(l.startDate);
    setLeaveEnd(l.endDate);
    setLeaveStatus(l.status);
    setLeaveReason(l.reason ?? '');
    setLeaveError(null);
    setLeavePreview(null);
    setLeaveDrawer(true);
  };
  const previewLeaveImpact = async () => {
    setLeavePreview(null);
    try {
      const month = (leaveStart || '').slice(0, 7) || '2026-12';
      const changeType = editingLeave ? 'LEAVE_UPDATE' : 'LEAVE_ADD';
      const payload = editingLeave
        ? {
            id: editingLeave.id,
            employeeId: leaveEmployee,
            startDate: leaveStart,
            endDate: leaveEnd,
            status: leaveStatus,
            reason: leaveReason || null,
          }
        : {
            employeeId: leaveEmployee,
            startDate: leaveStart,
            endDate: leaveEnd,
            status: leaveStatus,
            reason: leaveReason || null,
          };
      const res = await apiFetch('/api/v1/impact-preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ month, change: { type: changeType, payload } }),
      });
      if (!res.ok) {
        setLeavePreview(await readError(res));
        return;
      }
      const json = await res.json();
      const impact = json?.impact;
      const labels = Array.isArray(impact?.items)
        ? impact.items.map((i: { label?: string }) => i.label).filter(Boolean)
        : [];
      setLeavePreview(labels.length ? labels.join('; ') : 'No impact.');
    } catch {
      setLeavePreview('Network error.');
    }
  };
  const saveLeave = async () => {
    setLeaveSaving(true);
    setLeaveError(null);
    setBanner(null);
    try {
      const body = {
        employeeId: leaveEmployee,
        startDate: leaveStart,
        endDate: leaveEnd,
        status: leaveStatus,
        reason: leaveReason.trim() === '' ? null : leaveReason.trim(),
      };
      const res = editingLeave
        ? await apiFetch(`/api/v1/leaves/${editingLeave.id}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
          })
        : await apiFetch('/api/v1/leaves', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
          });
      if (!res.ok) {
        setLeaveError(await readError(res));
        return;
      }
      const json = await res.json();
      const impact = Array.isArray(json?.impact) ? json.impact : [];
      setBanner(
        impact.length
          ? `Saved. ${impact
              .map((i: { label?: string }) => i.label ?? '')
              .filter(Boolean)
              .join('; ')}`
          : 'Saved.',
      );
      setLeaveDrawer(false);
      await load();
    } catch {
      setLeaveError('Network error. Try again.');
    } finally {
      setLeaveSaving(false);
    }
  };
  const leaveAction = async (l: Leave, status: Leave['status']) => {
    const res = await apiFetch(`/api/v1/leaves/${l.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    });
    if (!res.ok) {
      alert(await readError(res));
      return;
    }
    const json = await res.json();
    const impact = Array.isArray(json?.impact) ? json.impact : [];
    setBanner(
      impact.length
        ? `${status}. ${impact
            .map((i: { label?: string }) => i.label ?? '')
            .filter(Boolean)
            .join('; ')}`
        : `${status}.`,
    );
    await load();
  };
  const removeLeave = async (l: Leave) => {
    if (!window.confirm('Delete this leave?')) return;
    const res = await apiFetch(`/api/v1/leaves/${l.id}`, { method: 'DELETE' });
    if (!res.ok) {
      alert(await readError(res));
      return;
    }
    await load();
  };

  // comp-off handlers
  const openNewComp = () => {
    setEditingComp(null);
    setCompEmployee(employees[0]?.id ?? '');
    setCompDate('');
    setCompStatus('REQUESTED');
    setCompReason('');
    setCompError(null);
    setCompDrawer(true);
  };
  const openEditComp = (c: CompOff) => {
    setEditingComp(c);
    setCompEmployee(c.employeeId);
    setCompDate(c.date);
    setCompStatus(c.status);
    setCompReason(c.reason ?? '');
    setCompError(null);
    setCompDrawer(true);
  };
  const saveComp = async () => {
    setCompSaving(true);
    setCompError(null);
    setBanner(null);
    try {
      const body = {
        employeeId: compEmployee,
        date: compDate,
        status: compStatus,
        reason: compReason.trim() === '' ? null : compReason.trim(),
      };
      const res = editingComp
        ? await apiFetch(`/api/v1/comp-offs/${editingComp.id}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
          })
        : await apiFetch('/api/v1/comp-offs', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
          });
      if (!res.ok) {
        setCompError(await readError(res));
        return;
      }
      const json = await res.json();
      const impact = Array.isArray(json?.impact) ? json.impact : [];
      setBanner(
        impact.length
          ? `Saved. ${impact
              .map((i: { label?: string }) => i.label ?? '')
              .filter(Boolean)
              .join('; ')}`
          : 'Saved.',
      );
      setCompDrawer(false);
      await load();
    } catch {
      setCompError('Network error. Try again.');
    } finally {
      setCompSaving(false);
    }
  };
  const compAction = async (c: CompOff, status: CompOff['status']) => {
    const res = await apiFetch(`/api/v1/comp-offs/${c.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    });
    if (!res.ok) {
      alert(await readError(res));
      return;
    }
    const json = await res.json();
    const impact = Array.isArray(json?.impact) ? json.impact : [];
    setBanner(
      impact.length
        ? `${status}. ${impact
            .map((i: { label?: string }) => i.label ?? '')
            .filter(Boolean)
            .join('; ')}`
        : `${status}.`,
    );
    await load();
  };
  const removeComp = async (c: CompOff) => {
    if (!window.confirm('Delete this comp-off?')) return;
    const res = await apiFetch(`/api/v1/comp-offs/${c.id}`, { method: 'DELETE' });
    if (!res.ok) {
      alert(await readError(res));
      return;
    }
    await load();
  };

  // unavailability handlers
  const openNewUnavail = () => {
    setEditingUnavail(null);
    setUnavailEmployee(employees[0]?.id ?? '');
    setUnavailDate('');
    setUnavailReason('');
    setUnavailError(null);
    setUnavailDrawer(true);
  };
  const openEditUnavail = (u: Unavailability) => {
    setEditingUnavail(u);
    setUnavailEmployee(u.employeeId);
    setUnavailDate(u.date);
    setUnavailReason(u.reason ?? '');
    setUnavailError(null);
    setUnavailDrawer(true);
  };
  const saveUnavail = async () => {
    setUnavailSaving(true);
    setUnavailError(null);
    setBanner(null);
    try {
      const body = {
        employeeId: unavailEmployee,
        date: unavailDate,
        reason: unavailReason.trim() === '' ? null : unavailReason.trim(),
      };
      const res = editingUnavail
        ? await apiFetch(`/api/v1/unavailability/${editingUnavail.id}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
          })
        : await apiFetch('/api/v1/unavailability', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
          });
      if (!res.ok) {
        setUnavailError(await readError(res));
        return;
      }
      const json = await res.json();
      const impact = Array.isArray(json?.impact) ? json.impact : [];
      setBanner(
        impact.length
          ? `Saved. ${impact
              .map((i: { label?: string }) => i.label ?? '')
              .filter(Boolean)
              .join('; ')}`
          : 'Saved.',
      );
      setUnavailDrawer(false);
      await load();
    } catch {
      setUnavailError('Network error. Try again.');
    } finally {
      setUnavailSaving(false);
    }
  };
  const removeUnavail = async (u: Unavailability) => {
    if (!window.confirm('Delete this unavailability?')) return;
    const res = await apiFetch(`/api/v1/unavailability/${u.id}`, { method: 'DELETE' });
    if (!res.ok) {
      alert(await readError(res));
      return;
    }
    await load();
  };

  if (loading) {
    return (
      <div className="p-6">
        <Spinner label="Loading availability" />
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

  const tabBtn = (t: Tab, label: string) => (
    <button
      type="button"
      onClick={() => setTab(t)}
      className={`rounded-control px-3 py-1.5 text-sm font-medium ${tab === t ? 'bg-primary text-white' : 'bg-surface text-text border-border border'}`}
    >
      {label}
    </button>
  );

  return (
    <div className="space-y-6 p-6">
      <h1 className="text-text text-2xl font-semibold">Availability</h1>
      {banner ? (
        <div>
          <Banner>{banner}</Banner>
        </div>
      ) : null}

      <div className="flex gap-2">
        {tabBtn('leaves', 'Leaves')}
        {tabBtn('compoffs', 'Comp-offs')}
        {tabBtn('unavail', 'Unavailability')}
      </div>

      {tab === 'leaves' && (
        <Card>
          <div className="flex items-center justify-between gap-3">
            <CardTitle>Leaves</CardTitle>
            <Button size="sm" onClick={openNewLeave}>
              New leave
            </Button>
          </div>
          {leaves.length === 0 ? (
            <div className="mt-3">
              <EmptyState title="No leaves yet" description="Add a leave." />
            </div>
          ) : (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-muted text-xs uppercase">
                    <th className="py-2 text-left">Employee</th>
                    <th className="py-2 text-left">From</th>
                    <th className="py-2 text-left">To</th>
                    <th className="py-2 text-left">Status</th>
                    <th className="py-2 text-left">Reason</th>
                    <th className="py-2 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {leaves.map((l) => (
                    <tr key={l.id} className="border-border border-t">
                      <td className="py-2">{empName(l.employeeId)}</td>
                      <td className="py-2 tabular-nums">{l.startDate}</td>
                      <td className="py-2 tabular-nums">{l.endDate}</td>
                      <td className="py-2">
                        <Badge
                          className={
                            l.status === 'APPROVED' ? 'bg-ok-bg text-ok' : 'bg-bg text-muted'
                          }
                        >
                          {l.status}
                        </Badge>
                        {l.status === 'APPROVED' ? (
                          <span className="text-muted ml-2 text-xs">Affects roster</span>
                        ) : null}
                      </td>
                      <td className="text-muted py-2">{l.reason ?? '—'}</td>
                      <td className="py-2 text-right">
                        <div className="flex justify-end gap-2">
                          {l.status === 'REQUESTED' ? (
                            <>
                              <Button size="sm" onClick={() => leaveAction(l, 'APPROVED')}>
                                Approve
                              </Button>
                              <Button
                                size="sm"
                                variant="secondary"
                                onClick={() => leaveAction(l, 'REJECTED')}
                              >
                                Reject
                              </Button>
                            </>
                          ) : null}
                          {l.status !== 'CANCELLED' ? (
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() => leaveAction(l, 'CANCELLED')}
                            >
                              Cancel
                            </Button>
                          ) : null}
                          <Button size="sm" variant="secondary" onClick={() => openEditLeave(l)}>
                            Edit
                          </Button>
                          <Button size="sm" variant="danger" onClick={() => removeLeave(l)}>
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
      )}

      {tab === 'compoffs' && (
        <Card>
          <div className="flex items-center justify-between gap-3">
            <CardTitle>Comp-offs</CardTitle>
            <Button size="sm" onClick={openNewComp}>
              New comp-off
            </Button>
          </div>
          {compoffs.length === 0 ? (
            <div className="mt-3">
              <EmptyState title="No comp-offs yet" description="Add a comp-off." />
            </div>
          ) : (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-muted text-xs uppercase">
                    <th className="py-2 text-left">Employee</th>
                    <th className="py-2 text-left">Date</th>
                    <th className="py-2 text-left">Status</th>
                    <th className="py-2 text-left">Reason</th>
                    <th className="py-2 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {compoffs.map((c) => (
                    <tr key={c.id} className="border-border border-t">
                      <td className="py-2">{empName(c.employeeId)}</td>
                      <td className="py-2 tabular-nums">{c.date}</td>
                      <td className="py-2">
                        <Badge
                          className={
                            c.status === 'APPROVED' ? 'bg-ok-bg text-ok' : 'bg-bg text-muted'
                          }
                        >
                          {c.status}
                        </Badge>
                      </td>
                      <td className="text-muted py-2">{c.reason ?? '—'}</td>
                      <td className="py-2 text-right">
                        <div className="flex justify-end gap-2">
                          {c.status === 'REQUESTED' ? (
                            <>
                              <Button size="sm" onClick={() => compAction(c, 'APPROVED')}>
                                Approve
                              </Button>
                              <Button
                                size="sm"
                                variant="secondary"
                                onClick={() => compAction(c, 'REJECTED')}
                              >
                                Reject
                              </Button>
                            </>
                          ) : null}
                          {c.status !== 'CANCELLED' ? (
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() => compAction(c, 'CANCELLED')}
                            >
                              Cancel
                            </Button>
                          ) : null}
                          <Button size="sm" variant="secondary" onClick={() => openEditComp(c)}>
                            Edit
                          </Button>
                          <Button size="sm" variant="danger" onClick={() => removeComp(c)}>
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
      )}

      {tab === 'unavail' && (
        <Card>
          <div className="flex items-center justify-between gap-3">
            <CardTitle>Unavailability</CardTitle>
            <Button size="sm" onClick={openNewUnavail}>
              New unavailability
            </Button>
          </div>
          {unavail.length === 0 ? (
            <div className="mt-3">
              <EmptyState title="No unavailability yet" description="Add an unavailability." />
            </div>
          ) : (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-muted text-xs uppercase">
                    <th className="py-2 text-left">Employee</th>
                    <th className="py-2 text-left">Date</th>
                    <th className="py-2 text-left">Reason</th>
                    <th className="py-2 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {unavail.map((u) => (
                    <tr key={u.id} className="border-border border-t">
                      <td className="py-2">{empName(u.employeeId)}</td>
                      <td className="py-2 tabular-nums">{u.date}</td>
                      <td className="text-muted py-2">{u.reason ?? '—'}</td>
                      <td className="py-2 text-right">
                        <div className="flex justify-end gap-2">
                          <Button size="sm" variant="secondary" onClick={() => openEditUnavail(u)}>
                            Edit
                          </Button>
                          <Button size="sm" variant="danger" onClick={() => removeUnavail(u)}>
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
      )}

      {/* Leave drawer */}
      <Drawer
        open={leaveDrawer}
        onClose={() => setLeaveDrawer(false)}
        title={editingLeave ? 'Edit leave' : 'New leave'}
        footer={
          <>
            <Button variant="secondary" onClick={() => setLeaveDrawer(false)}>
              Cancel
            </Button>
            <Button onClick={saveLeave} loading={leaveSaving}>
              Save
            </Button>
          </>
        }
      >
        {leaveError ? (
          <div className="mb-3">
            <Banner>{leaveError}</Banner>
          </div>
        ) : null}
        {leavePreview ? (
          <div className="mb-3">
            <Banner>{leavePreview}</Banner>
          </div>
        ) : null}
        <div className="space-y-4">
          <FormField id="lv-emp" label="Employee" required>
            {(props) => (
              <Select
                {...props}
                options={empOptions}
                value={leaveEmployee}
                onChange={(e) => setLeaveEmployee(e.target.value)}
              />
            )}
          </FormField>
          <FormField id="lv-start" label="From" required hint="YYYY-MM-DD">
            {(props) => (
              <TextInput
                {...props}
                value={leaveStart}
                onChange={(e) => setLeaveStart(e.target.value)}
              />
            )}
          </FormField>
          <FormField id="lv-end" label="To" required hint="YYYY-MM-DD">
            {(props) => (
              <TextInput
                {...props}
                value={leaveEnd}
                onChange={(e) => setLeaveEnd(e.target.value)}
              />
            )}
          </FormField>
          <FormField id="lv-status" label="Status">
            {(props) => (
              <Select
                {...props}
                options={statusOptions}
                value={leaveStatus}
                onChange={(e) => setLeaveStatus(e.target.value)}
              />
            )}
          </FormField>
          <FormField id="lv-reason" label="Reason">
            {(props) => (
              <TextInput
                {...props}
                value={leaveReason}
                onChange={(e) => setLeaveReason(e.target.value)}
              />
            )}
          </FormField>
          <Button size="sm" variant="secondary" onClick={previewLeaveImpact}>
            Preview impact
          </Button>
        </div>
      </Drawer>

      {/* Comp-off drawer */}
      <Drawer
        open={compDrawer}
        onClose={() => setCompDrawer(false)}
        title={editingComp ? 'Edit comp-off' : 'New comp-off'}
        footer={
          <>
            <Button variant="secondary" onClick={() => setCompDrawer(false)}>
              Cancel
            </Button>
            <Button onClick={saveComp} loading={compSaving}>
              Save
            </Button>
          </>
        }
      >
        {compError ? (
          <div className="mb-3">
            <Banner>{compError}</Banner>
          </div>
        ) : null}
        <div className="space-y-4">
          <FormField id="co-emp" label="Employee" required>
            {(props) => (
              <Select
                {...props}
                options={empOptions}
                value={compEmployee}
                onChange={(e) => setCompEmployee(e.target.value)}
              />
            )}
          </FormField>
          <FormField id="co-date" label="Date" required hint="YYYY-MM-DD">
            {(props) => (
              <TextInput
                {...props}
                value={compDate}
                onChange={(e) => setCompDate(e.target.value)}
              />
            )}
          </FormField>
          <FormField id="co-status" label="Status">
            {(props) => (
              <Select
                {...props}
                options={statusOptions}
                value={compStatus}
                onChange={(e) => setCompStatus(e.target.value)}
              />
            )}
          </FormField>
          <FormField id="co-reason" label="Reason">
            {(props) => (
              <TextInput
                {...props}
                value={compReason}
                onChange={(e) => setCompReason(e.target.value)}
              />
            )}
          </FormField>
        </div>
      </Drawer>

      {/* Unavailability drawer */}
      <Drawer
        open={unavailDrawer}
        onClose={() => setUnavailDrawer(false)}
        title={editingUnavail ? 'Edit unavailability' : 'New unavailability'}
        footer={
          <>
            <Button variant="secondary" onClick={() => setUnavailDrawer(false)}>
              Cancel
            </Button>
            <Button onClick={saveUnavail} loading={unavailSaving}>
              Save
            </Button>
          </>
        }
      >
        {unavailError ? (
          <div className="mb-3">
            <Banner>{unavailError}</Banner>
          </div>
        ) : null}
        <div className="space-y-4">
          <FormField id="ua-emp" label="Employee" required>
            {(props) => (
              <Select
                {...props}
                options={empOptions}
                value={unavailEmployee}
                onChange={(e) => setUnavailEmployee(e.target.value)}
              />
            )}
          </FormField>
          <FormField id="ua-date" label="Date" required hint="YYYY-MM-DD">
            {(props) => (
              <TextInput
                {...props}
                value={unavailDate}
                onChange={(e) => setUnavailDate(e.target.value)}
              />
            )}
          </FormField>
          <FormField id="ua-reason" label="Reason">
            {(props) => (
              <TextInput
                {...props}
                value={unavailReason}
                onChange={(e) => setUnavailReason(e.target.value)}
              />
            )}
          </FormField>
        </div>
      </Drawer>
    </div>
  );
}

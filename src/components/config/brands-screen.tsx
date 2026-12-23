'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { apiFetch } from '@/lib/apiClient';
import { Banner, EmptyState, Spinner } from '@/components/ui/feedback';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Drawer } from '@/components/ui/overlay';
import { ConfirmDialog } from '@/components/ui/overlay';
import { FormField } from '@/components/ui/field';
import { TextInput, NumberInput, Select, Toggle } from '@/components/ui/inputs';

interface Brand {
  id: string;
  name: string;
  isActive: boolean;
  notes: string | null;
}

interface ProcessType {
  id: string;
  name: string;
  isActive: boolean;
}

interface Calendar {
  id: string;
  name: string;
  holidayBehaviour: string;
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

export function BrandsScreen() {
  const [brands, setBrands] = useState<Brand[]>([]);
  const [processTypes, setProcessTypes] = useState<ProcessType[]>([]);
  const [processes, setProcesses] = useState<Process[]>([]);
  const [calendars, setCalendars] = useState<Calendar[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [brandFilter, setBrandFilter] = useState('');

  // brand drawer
  const [brandDrawerOpen, setBrandDrawerOpen] = useState(false);
  const [editingBrand, setEditingBrand] = useState<Brand | null>(null);
  const [brandName, setBrandName] = useState('');
  const [brandNotes, setBrandNotes] = useState('');
  const [brandActive, setBrandActive] = useState(true);
  const [brandSaving, setBrandSaving] = useState(false);
  const [brandError, setBrandError] = useState<string | null>(null);

  // process type drawer
  const [ptDrawerOpen, setPtDrawerOpen] = useState(false);
  const [editingPt, setEditingPt] = useState<ProcessType | null>(null);
  const [ptName, setPtName] = useState('');
  const [ptActive, setPtActive] = useState(true);
  const [ptSaving, setPtSaving] = useState(false);
  const [ptError, setPtError] = useState<string | null>(null);

  // process drawer
  const [processDrawerOpen, setProcessDrawerOpen] = useState(false);
  const [editingProcess, setEditingProcess] = useState<Process | null>(null);
  const [processBrand, setProcessBrand] = useState('');
  const [processType, setProcessType] = useState('');
  const [processName, setProcessName] = useState('');
  const [processCalendar, setProcessCalendar] = useState('');
  const [processMinStaff, setProcessMinStaff] = useState('1');
  const [processShiftStart, setProcessShiftStart] = useState('');
  const [processShiftEnd, setProcessShiftEnd] = useState('');
  const [processActive, setProcessActive] = useState(true);
  const [processSaving, setProcessSaving] = useState(false);
  const [processError, setProcessError] = useState<string | null>(null);

  const [deleting, setDeleting] = useState<{ kind: string; id: string; name: string } | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [b, pt, p, c] = await Promise.all([
        apiFetch('/api/v1/brands'),
        apiFetch('/api/v1/process-types'),
        apiFetch('/api/v1/processes'),
        apiFetch('/api/v1/calendars'),
      ]);
      if (!b.ok || !pt.ok || !p.ok || !c.ok) {
        setError('Could not load configuration data.');
        return;
      }
      const bj = await b.json();
      const ptj = await pt.json();
      const pj = await p.json();
      const cj = await c.json();
      setBrands(Array.isArray(bj?.items) ? bj.items : []);
      setProcessTypes(Array.isArray(ptj?.items) ? ptj.items : []);
      setProcesses(Array.isArray(pj?.items) ? pj.items : []);
      setCalendars(Array.isArray(cj?.items) ? cj.items : []);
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

  const brandNameOf = (id: string) => brands.find((b) => b.id === id)?.name ?? '—';
  const processTypeNameOf = (id: string) => processTypes.find((t) => t.id === id)?.name ?? '—';
  const calendarNameOf = (id: string) => calendars.find((c) => c.id === id)?.name ?? '—';

  const filteredProcesses = useMemo(() => {
    if (!brandFilter) return processes;
    return processes.filter((p) => p.brandId === brandFilter);
  }, [processes, brandFilter]);

  // brand handlers
  const openNewBrand = () => {
    setEditingBrand(null);
    setBrandName('');
    setBrandNotes('');
    setBrandActive(true);
    setBrandError(null);
    setBrandDrawerOpen(true);
  };
  const openEditBrand = (brand: Brand) => {
    setEditingBrand(brand);
    setBrandName(brand.name);
    setBrandNotes(brand.notes ?? '');
    setBrandActive(brand.isActive);
    setBrandError(null);
    setBrandDrawerOpen(true);
  };
  const saveBrand = async () => {
    setBrandSaving(true);
    setBrandError(null);
    try {
      const body = {
        name: brandName.trim(),
        notes: brandNotes.trim() || null,
        isActive: brandActive,
      };
      const res = editingBrand
        ? await apiFetch(`/api/v1/brands/${editingBrand.id}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
          })
        : await apiFetch('/api/v1/brands', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
          });
      if (!res.ok) {
        setBrandError(await readError(res));
        return;
      }
      setBrandDrawerOpen(false);
      await load();
    } catch {
      setBrandError('Network error. Try again.');
    } finally {
      setBrandSaving(false);
    }
  };

  // process type handlers
  const openNewPt = () => {
    setEditingPt(null);
    setPtName('');
    setPtActive(true);
    setPtError(null);
    setPtDrawerOpen(true);
  };
  const openEditPt = (pt: ProcessType) => {
    setEditingPt(pt);
    setPtName(pt.name);
    setPtActive(pt.isActive);
    setPtError(null);
    setPtDrawerOpen(true);
  };
  const savePt = async () => {
    setPtSaving(true);
    setPtError(null);
    try {
      const body = { name: ptName.trim(), isActive: ptActive };
      const res = editingPt
        ? await apiFetch(`/api/v1/process-types/${editingPt.id}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
          })
        : await apiFetch('/api/v1/process-types', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
          });
      if (!res.ok) {
        setPtError(await readError(res));
        return;
      }
      setPtDrawerOpen(false);
      await load();
    } catch {
      setPtError('Network error. Try again.');
    } finally {
      setPtSaving(false);
    }
  };

  // process handlers
  const openNewProcess = () => {
    setEditingProcess(null);
    setProcessBrand(brandFilter || (brands[0]?.id ?? ''));
    setProcessType(processTypes[0]?.id ?? '');
    setProcessName('');
    setProcessCalendar(calendars[0]?.id ?? '');
    setProcessMinStaff('1');
    setProcessShiftStart('');
    setProcessShiftEnd('');
    setProcessActive(true);
    setProcessError(null);
    setProcessDrawerOpen(true);
  };
  const openEditProcess = (proc: Process) => {
    setEditingProcess(proc);
    setProcessBrand(proc.brandId);
    setProcessType(proc.processTypeId);
    setProcessName(proc.name);
    setProcessCalendar(proc.calendarProfileId);
    setProcessMinStaff(String(proc.minStaffDefault));
    setProcessShiftStart(proc.shiftStart ?? '');
    setProcessShiftEnd(proc.shiftEnd ?? '');
    setProcessActive(proc.isActive);
    setProcessError(null);
    setProcessDrawerOpen(true);
  };
  const saveProcess = async () => {
    setProcessSaving(true);
    setProcessError(null);
    try {
      const body: Record<string, unknown> = {
        brandId: processBrand,
        processTypeId: processType,
        name: processName.trim(),
        calendarProfileId: processCalendar,
        minStaffDefault: Number(processMinStaff),
        shiftStart: processShiftStart.trim() || null,
        shiftEnd: processShiftEnd.trim() || null,
        isActive: processActive,
      };
      const res = editingProcess
        ? await apiFetch(`/api/v1/processes/${editingProcess.id}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
          })
        : await apiFetch('/api/v1/processes', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
          });
      if (!res.ok) {
        setProcessError(await readError(res));
        return;
      }
      setProcessDrawerOpen(false);
      await load();
    } catch {
      setProcessError('Network error. Try again.');
    } finally {
      setProcessSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    setDeleteLoading(true);
    try {
      const url =
        deleting.kind === 'brand'
          ? `/api/v1/brands/${deleting.id}`
          : deleting.kind === 'processType'
            ? `/api/v1/process-types/${deleting.id}`
            : `/api/v1/processes/${deleting.id}`;
      const res = await apiFetch(url, { method: 'DELETE' });
      if (!res.ok) {
        alert(await readError(res));
        return;
      }
      setDeleting(null);
      await load();
    } catch {
      alert('Network error. Try again.');
    } finally {
      setDeleteLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="p-6">
        <Spinner label="Loading configuration" />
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

  const brandOptions = brands.map((b) => ({ value: b.id, label: b.name }));
  const processTypeOptions = processTypes.map((t) => ({ value: t.id, label: t.name }));
  const calendarOptions = calendars.map((c) => ({ value: c.id, label: c.name }));

  return (
    <div className="space-y-6 p-6">
      <h1 className="text-text text-2xl font-semibold">Brands, processes and process types</h1>

      {/* Process types */}
      <Card>
        <div className="flex items-center justify-between gap-3">
          <CardTitle>Process types</CardTitle>
          <Button size="sm" onClick={openNewPt}>
            New process type
          </Button>
        </div>
        {processTypes.length === 0 ? (
          <div className="mt-3">
            <EmptyState
              title="No process types yet"
              description="Add a process type (e.g. Customer support)."
            />
          </div>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-muted text-xs uppercase">
                  <th className="py-2 text-left">Name</th>
                  <th className="py-2 text-left">Status</th>
                  <th className="py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {processTypes.map((pt) => (
                  <tr key={pt.id} className="border-border border-t">
                    <td className="py-2">{pt.name}</td>
                    <td className="py-2">
                      <Badge className={pt.isActive ? 'bg-ok-bg text-ok' : 'bg-bg text-muted'}>
                        {pt.isActive ? 'Active' : 'Inactive'}
                      </Badge>
                    </td>
                    <td className="py-2 text-right">
                      <div className="flex justify-end gap-2">
                        <Button size="sm" variant="secondary" onClick={() => openEditPt(pt)}>
                          Edit
                        </Button>
                        <Button
                          size="sm"
                          variant="danger"
                          onClick={() =>
                            setDeleting({ kind: 'processType', id: pt.id, name: pt.name })
                          }
                        >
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

      {/* Brands */}
      <Card>
        <div className="flex items-center justify-between gap-3">
          <CardTitle>Brands</CardTitle>
          <Button size="sm" onClick={openNewBrand}>
            New brand
          </Button>
        </div>
        {brands.length === 0 ? (
          <div className="mt-3">
            <EmptyState title="No brands yet" description="Add a brand to group processes." />
          </div>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-muted text-xs uppercase">
                  <th className="py-2 text-left">Name</th>
                  <th className="py-2 text-left">Notes</th>
                  <th className="py-2 text-left">Status</th>
                  <th className="py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {brands.map((brand) => (
                  <tr key={brand.id} className="border-border border-t">
                    <td className="py-2">{brand.name}</td>
                    <td className="text-muted py-2">{brand.notes ?? '—'}</td>
                    <td className="py-2">
                      <Badge className={brand.isActive ? 'bg-ok-bg text-ok' : 'bg-bg text-muted'}>
                        {brand.isActive ? 'Active' : 'Inactive'}
                      </Badge>
                    </td>
                    <td className="py-2 text-right">
                      <div className="flex justify-end gap-2">
                        <Button size="sm" variant="secondary" onClick={() => openEditBrand(brand)}>
                          Edit
                        </Button>
                        <Button
                          size="sm"
                          variant="danger"
                          onClick={() =>
                            setDeleting({ kind: 'brand', id: brand.id, name: brand.name })
                          }
                        >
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

      {/* Processes */}
      <Card>
        <div className="flex items-center justify-between gap-3">
          <CardTitle>Processes</CardTitle>
          <div className="flex items-center gap-2">
            <Select
              id="process-brand-filter"
              aria-label="Filter processes by brand"
              options={[{ value: '', label: 'All brands' }, ...brandOptions]}
              value={brandFilter}
              onChange={(e) => setBrandFilter(e.target.value)}
            />
            <Button size="sm" onClick={openNewProcess}>
              New process
            </Button>
          </div>
        </div>
        {filteredProcesses.length === 0 ? (
          <div className="mt-3">
            <EmptyState title="No processes yet" description="Add a process to a brand." />
          </div>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-muted text-xs uppercase">
                  <th className="py-2 text-left">Name</th>
                  <th className="py-2 text-left">Brand</th>
                  <th className="py-2 text-left">Type</th>
                  <th className="py-2 text-left">Calendar</th>
                  <th className="py-2 text-left">Min staff</th>
                  <th className="py-2 text-left">Shift</th>
                  <th className="py-2 text-left">Status</th>
                  <th className="py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredProcesses.map((proc) => (
                  <tr key={proc.id} className="border-border border-t">
                    <td className="py-2">{proc.name}</td>
                    <td className="py-2">{brandNameOf(proc.brandId)}</td>
                    <td className="py-2">{processTypeNameOf(proc.processTypeId)}</td>
                    <td className="py-2">{calendarNameOf(proc.calendarProfileId)}</td>
                    <td className="py-2 tabular-nums">{proc.minStaffDefault}</td>
                    <td className="py-2 text-xs">
                      {proc.shiftStart && proc.shiftEnd
                        ? `${proc.shiftStart}–${proc.shiftEnd}`
                        : '—'}
                    </td>
                    <td className="py-2">
                      <Badge className={proc.isActive ? 'bg-ok-bg text-ok' : 'bg-bg text-muted'}>
                        {proc.isActive ? 'Active' : 'Inactive'}
                      </Badge>
                    </td>
                    <td className="py-2 text-right">
                      <div className="flex justify-end gap-2">
                        <Button size="sm" variant="secondary" onClick={() => openEditProcess(proc)}>
                          Edit
                        </Button>
                        <Button
                          size="sm"
                          variant="danger"
                          onClick={() =>
                            setDeleting({ kind: 'process', id: proc.id, name: proc.name })
                          }
                        >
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

      {/* Drawers */}
      <Drawer
        open={ptDrawerOpen}
        onClose={() => setPtDrawerOpen(false)}
        title={editingPt ? 'Edit process type' : 'New process type'}
        footer={
          <>
            <Button variant="secondary" onClick={() => setPtDrawerOpen(false)}>
              Cancel
            </Button>
            <Button onClick={savePt} loading={ptSaving}>
              Save
            </Button>
          </>
        }
      >
        {ptError ? (
          <div className="mb-3">
            <Banner>{ptError}</Banner>
          </div>
        ) : null}
        <div className="space-y-4">
          <FormField id="pt-name" label="Name" required>
            {(props) => (
              <TextInput {...props} value={ptName} onChange={(e) => setPtName(e.target.value)} />
            )}
          </FormField>
          <Toggle
            id="pt-active"
            label="Active"
            checked={ptActive}
            onChange={(e) => setPtActive(e.target.checked)}
          />
        </div>
      </Drawer>

      <Drawer
        open={brandDrawerOpen}
        onClose={() => setBrandDrawerOpen(false)}
        title={editingBrand ? 'Edit brand' : 'New brand'}
        footer={
          <>
            <Button variant="secondary" onClick={() => setBrandDrawerOpen(false)}>
              Cancel
            </Button>
            <Button onClick={saveBrand} loading={brandSaving}>
              Save
            </Button>
          </>
        }
      >
        {brandError ? (
          <div className="mb-3">
            <Banner>{brandError}</Banner>
          </div>
        ) : null}
        <div className="space-y-4">
          <FormField id="brand-name" label="Name" required>
            {(props) => (
              <TextInput
                {...props}
                value={brandName}
                onChange={(e) => setBrandName(e.target.value)}
              />
            )}
          </FormField>
          <FormField id="brand-notes" label="Notes">
            {(props) => (
              <TextInput
                {...props}
                value={brandNotes}
                onChange={(e) => setBrandNotes(e.target.value)}
              />
            )}
          </FormField>
          <Toggle
            id="brand-active"
            label="Active"
            checked={brandActive}
            onChange={(e) => setBrandActive(e.target.checked)}
          />
        </div>
      </Drawer>

      <Drawer
        open={processDrawerOpen}
        onClose={() => setProcessDrawerOpen(false)}
        title={editingProcess ? 'Edit process' : 'New process'}
        footer={
          <>
            <Button variant="secondary" onClick={() => setProcessDrawerOpen(false)}>
              Cancel
            </Button>
            <Button onClick={saveProcess} loading={processSaving}>
              Save
            </Button>
          </>
        }
      >
        {processError ? (
          <div className="mb-3">
            <Banner>{processError}</Banner>
          </div>
        ) : null}
        <div className="space-y-4">
          <FormField id="process-brand" label="Brand" required>
            {(props) => (
              <Select
                {...props}
                options={brandOptions}
                value={processBrand}
                onChange={(e) => setProcessBrand(e.target.value)}
              />
            )}
          </FormField>
          <FormField id="process-type" label="Process type" required>
            {(props) => (
              <Select
                {...props}
                options={processTypeOptions}
                value={processType}
                onChange={(e) => setProcessType(e.target.value)}
              />
            )}
          </FormField>
          <FormField id="process-name" label="Name" required>
            {(props) => (
              <TextInput
                {...props}
                value={processName}
                onChange={(e) => setProcessName(e.target.value)}
              />
            )}
          </FormField>
          <FormField id="process-calendar" label="Calendar profile" required>
            {(props) => (
              <Select
                {...props}
                options={calendarOptions}
                value={processCalendar}
                onChange={(e) => setProcessCalendar(e.target.value)}
              />
            )}
          </FormField>
          <FormField id="process-minstaff" label="Minimum staff" required>
            {(props) => (
              <NumberInput
                {...props}
                value={processMinStaff}
                onChange={(e) => setProcessMinStaff(e.target.value)}
                min={0}
              />
            )}
          </FormField>
          <FormField id="process-shift-start" label="Shift start" hint="Optional, HH:MM">
            {(props) => (
              <TextInput
                {...props}
                value={processShiftStart}
                onChange={(e) => setProcessShiftStart(e.target.value)}
              />
            )}
          </FormField>
          <FormField id="process-shift-end" label="Shift end" hint="Optional, HH:MM">
            {(props) => (
              <TextInput
                {...props}
                value={processShiftEnd}
                onChange={(e) => setProcessShiftEnd(e.target.value)}
              />
            )}
          </FormField>
          <Toggle
            id="process-active"
            label="Active"
            checked={processActive}
            onChange={(e) => setProcessActive(e.target.checked)}
          />
        </div>
      </Drawer>

      <ConfirmDialog
        open={deleting !== null}
        onClose={() => setDeleting(null)}
        onConfirm={confirmDelete}
        title="Delete record"
        description={
          deleting ? `Delete ${deleting.name}? This only works if nothing references it.` : ''
        }
        confirmLabel="Delete"
        danger
        loading={deleteLoading}
      />
    </div>
  );
}

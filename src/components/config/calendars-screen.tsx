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
import { TextInput, Select } from '@/components/ui/inputs';

const WEEKDAY_LABELS: Record<number, string> = {
  1: 'Mon',
  2: 'Tue',
  3: 'Wed',
  4: 'Thu',
  5: 'Fri',
  6: 'Sat',
  7: 'Sun',
};

interface CalendarDay {
  weekday: number;
  operates: boolean;
}

interface Calendar {
  id: string;
  name: string;
  holidayBehaviour: 'OPERATES' | 'CLOSED';
  days: CalendarDay[];
}

interface Holiday {
  id: string;
  date: string;
  name: string;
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

function computedSentence(days: CalendarDay[], behaviour: 'OPERATES' | 'CLOSED'): string {
  const operating = days.filter((d) => d.operates).map((d) => WEEKDAY_LABELS[d.weekday] ?? '');
  const dayPart =
    operating.length === 7
      ? 'Runs every day'
      : operating.length === 0
        ? 'Runs no days'
        : `Runs ${operating.join(', ')}`;
  const holidayPart =
    behaviour === 'CLOSED' ? ', closed on public holidays' : ', including public holidays';
  return dayPart + holidayPart;
}

export function CalendarsScreen() {
  const [calendars, setCalendars] = useState<Calendar[]>([]);
  const [holidays, setHolidays] = useState<Holiday[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // calendar drawer
  const [calDrawerOpen, setCalDrawerOpen] = useState(false);
  const [editingCal, setEditingCal] = useState<Calendar | null>(null);
  const [calName, setCalName] = useState('');
  const [calBehaviour, setCalBehaviour] = useState<'OPERATES' | 'CLOSED'>('CLOSED');
  const [calDays, setCalDays] = useState<CalendarDay[]>(
    [1, 2, 3, 4, 5, 6, 7].map((w) => ({ weekday: w, operates: true })),
  );
  const [calSaving, setCalSaving] = useState(false);
  const [calError, setCalError] = useState<string | null>(null);

  // holiday drawer
  const [holDrawerOpen, setHolDrawerOpen] = useState(false);
  const [holDate, setHolDate] = useState('');
  const [holName, setHolName] = useState('');
  const [holSaving, setHolSaving] = useState(false);
  const [holError, setHolError] = useState<string | null>(null);

  const [deletingCal, setDeletingCal] = useState<Calendar | null>(null);
  const [deletingHol, setDeletingHol] = useState<Holiday | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [c, h] = await Promise.all([
        apiFetch('/api/v1/calendars'),
        apiFetch('/api/v1/holidays'),
      ]);
      if (!c.ok || !h.ok) {
        setError('Could not load calendar data.');
        return;
      }
      const cj = await c.json();
      const hj = await h.json();
      setCalendars(Array.isArray(cj?.items) ? cj.items : []);
      setHolidays(Array.isArray(hj?.items) ? hj.items : []);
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

  const openNewCal = () => {
    setEditingCal(null);
    setCalName('');
    setCalBehaviour('CLOSED');
    setCalDays([1, 2, 3, 4, 5, 6, 7].map((w) => ({ weekday: w, operates: true })));
    setCalError(null);
    setCalDrawerOpen(true);
  };
  const openEditCal = (cal: Calendar) => {
    setEditingCal(cal);
    setCalName(cal.name);
    setCalBehaviour(cal.holidayBehaviour);
    setCalDays(
      [1, 2, 3, 4, 5, 6, 7].map((w) => ({
        weekday: w,
        operates: cal.days.find((d) => d.weekday === w)?.operates ?? true,
      })),
    );
    setCalError(null);
    setCalDrawerOpen(true);
  };
  const toggleDay = (weekday: number) => {
    setCalDays((prev) =>
      prev.map((d) => (d.weekday === weekday ? { ...d, operates: !d.operates } : d)),
    );
  };
  const saveCal = async () => {
    setCalSaving(true);
    setCalError(null);
    try {
      const body = { name: calName.trim(), holidayBehaviour: calBehaviour, days: calDays };
      const res = editingCal
        ? await apiFetch(`/api/v1/calendars/${editingCal.id}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
          })
        : await apiFetch('/api/v1/calendars', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
          });
      if (!res.ok) {
        setCalError(await readError(res));
        return;
      }
      setCalDrawerOpen(false);
      await load();
    } catch {
      setCalError('Network error. Try again.');
    } finally {
      setCalSaving(false);
    }
  };

  const openNewHol = () => {
    setHolDate('');
    setHolName('');
    setHolError(null);
    setHolDrawerOpen(true);
  };
  const saveHol = async () => {
    setHolSaving(true);
    setHolError(null);
    try {
      const res = await apiFetch('/api/v1/holidays', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ date: holDate, name: holName.trim() }),
      });
      if (!res.ok) {
        setHolError(await readError(res));
        return;
      }
      setHolDrawerOpen(false);
      await load();
    } catch {
      setHolError('Network error. Try again.');
    } finally {
      setHolSaving(false);
    }
  };

  const confirmDelete = async () => {
    setDeleteLoading(true);
    try {
      if (deletingCal) {
        const res = await apiFetch(`/api/v1/calendars/${deletingCal.id}`, { method: 'DELETE' });
        if (!res.ok) {
          alert(await readError(res));
          return;
        }
        setDeletingCal(null);
      } else if (deletingHol) {
        const res = await apiFetch(`/api/v1/holidays/${deletingHol.id}`, { method: 'DELETE' });
        if (!res.ok) {
          alert(await readError(res));
          return;
        }
        setDeletingHol(null);
      }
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
        <Spinner label="Loading calendars" />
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

  const behaviourOptions = [
    { value: 'OPERATES', label: 'Operates on holidays' },
    { value: 'CLOSED', label: 'Closed on holidays' },
  ];

  return (
    <div className="space-y-6 p-6">
      <h1 className="text-text text-2xl font-semibold">Calendars and holidays</h1>

      <Card>
        <div className="flex items-center justify-between gap-3">
          <CardTitle>Calendar profiles</CardTitle>
          <Button size="sm" onClick={openNewCal}>
            New calendar
          </Button>
        </div>
        {calendars.length === 0 ? (
          <div className="mt-3">
            <EmptyState title="No calendars yet" description="Add a calendar profile." />
          </div>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-muted text-xs uppercase">
                  <th className="py-2 text-left">Name</th>
                  <th className="py-2 text-left">Behaviour</th>
                  <th className="py-2 text-left">Summary</th>
                  <th className="py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {calendars.map((cal) => (
                  <tr key={cal.id} className="border-border border-t">
                    <td className="py-2">{cal.name}</td>
                    <td className="py-2">
                      <Badge
                        className={
                          cal.holidayBehaviour === 'CLOSED'
                            ? 'bg-bg text-muted'
                            : 'bg-ok-bg text-ok'
                        }
                      >
                        {cal.holidayBehaviour === 'CLOSED'
                          ? 'Closed on holidays'
                          : 'Operates on holidays'}
                      </Badge>
                    </td>
                    <td className="py-2 text-xs">
                      {computedSentence(cal.days, cal.holidayBehaviour)}
                    </td>
                    <td className="py-2 text-right">
                      <div className="flex justify-end gap-2">
                        <Button size="sm" variant="secondary" onClick={() => openEditCal(cal)}>
                          Edit
                        </Button>
                        <Button size="sm" variant="danger" onClick={() => setDeletingCal(cal)}>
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
          <CardTitle>Holidays</CardTitle>
          <Button size="sm" onClick={openNewHol}>
            New holiday
          </Button>
        </div>
        {holidays.length === 0 ? (
          <div className="mt-3">
            <EmptyState title="No holidays yet" description="Add a public holiday." />
          </div>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-muted text-xs uppercase">
                  <th className="py-2 text-left">Date</th>
                  <th className="py-2 text-left">Name</th>
                  <th className="py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {holidays.map((h) => (
                  <tr key={h.id} className="border-border border-t">
                    <td className="py-2 tabular-nums">{h.date}</td>
                    <td className="py-2">{h.name}</td>
                    <td className="py-2 text-right">
                      <Button size="sm" variant="danger" onClick={() => setDeletingHol(h)}>
                        Delete
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Drawer
        open={calDrawerOpen}
        onClose={() => setCalDrawerOpen(false)}
        title={editingCal ? 'Edit calendar' : 'New calendar'}
        footer={
          <>
            <Button variant="secondary" onClick={() => setCalDrawerOpen(false)}>
              Cancel
            </Button>
            <Button onClick={saveCal} loading={calSaving}>
              Save
            </Button>
          </>
        }
      >
        {calError ? (
          <div className="mb-3">
            <Banner>{calError}</Banner>
          </div>
        ) : null}
        <div className="space-y-4">
          <FormField id="cal-name" label="Name" required>
            {(props) => (
              <TextInput {...props} value={calName} onChange={(e) => setCalName(e.target.value)} />
            )}
          </FormField>
          <FormField id="cal-behaviour" label="Holiday behaviour" required>
            {(props) => (
              <Select
                {...props}
                options={behaviourOptions}
                value={calBehaviour}
                onChange={(e) => setCalBehaviour(e.target.value as 'OPERATES' | 'CLOSED')}
              />
            )}
          </FormField>
          <div>
            <p className="mb-2 text-sm font-medium">Operating days</p>
            <div className="flex flex-wrap gap-2">
              {calDays.map((d) => (
                <button
                  key={d.weekday}
                  type="button"
                  onClick={() => toggleDay(d.weekday)}
                  className={`rounded-control h-11 min-w-11 border px-2 text-[13px] font-medium transition-colors ${
                    d.operates
                      ? 'border-primary bg-primary text-white'
                      : 'border-border bg-surface text-text hover:bg-bg'
                  }`}
                >
                  {WEEKDAY_LABELS[d.weekday] ?? ''}
                </button>
              ))}
            </div>
          </div>
          <p className="text-muted text-xs">{computedSentence(calDays, calBehaviour)}</p>
        </div>
      </Drawer>

      <Drawer
        open={holDrawerOpen}
        onClose={() => setHolDrawerOpen(false)}
        title="New holiday"
        footer={
          <>
            <Button variant="secondary" onClick={() => setHolDrawerOpen(false)}>
              Cancel
            </Button>
            <Button onClick={saveHol} loading={holSaving}>
              Save
            </Button>
          </>
        }
      >
        {holError ? (
          <div className="mb-3">
            <Banner>{holError}</Banner>
          </div>
        ) : null}
        <div className="space-y-4">
          <FormField id="hol-date" label="Date" required hint="YYYY-MM-DD">
            {(props) => (
              <TextInput {...props} value={holDate} onChange={(e) => setHolDate(e.target.value)} />
            )}
          </FormField>
          <FormField id="hol-name" label="Name" required>
            {(props) => (
              <TextInput {...props} value={holName} onChange={(e) => setHolName(e.target.value)} />
            )}
          </FormField>
        </div>
      </Drawer>

      <ConfirmDialog
        open={deletingCal !== null || deletingHol !== null}
        onClose={() => {
          setDeletingCal(null);
          setDeletingHol(null);
        }}
        onConfirm={confirmDelete}
        title="Delete record"
        description={
          deletingCal
            ? `Delete calendar ${deletingCal.name}?`
            : deletingHol
              ? `Delete holiday ${deletingHol.name}?`
              : ''
        }
        confirmLabel="Delete"
        danger
        loading={deleteLoading}
      />
    </div>
  );
}

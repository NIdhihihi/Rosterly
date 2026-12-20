'use client';

import { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '@/lib/apiClient';
import { Banner, EmptyState, Spinner } from '@/components/ui/feedback';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { FormField } from '@/components/ui/field';
import { TextInput, NumberInput, Select, Toggle } from '@/components/ui/inputs';

const WEEKDAY_LABELS: Record<number, string> = {
  1: 'Mon',
  2: 'Tue',
  3: 'Wed',
  4: 'Thu',
  5: 'Fri',
  6: 'Sat',
  7: 'Sun',
};

interface Settings {
  weekStartsOn: number;
  timezone: string;
  defaultWeeklyOffsPerWeek: number;
  nonOperatingWeekdaysCountTowardWeeklyOff: boolean;
  generatorUsesBackupCover: boolean;
  defaultCoverAllocationPercent: number;
  maxRepairIterations: number;
  suggestionsPerConflict: number;
  autoRepairOnInputChange: boolean;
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

export function SettingsScreen() {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // form state
  const [weekStartsOn, setWeekStartsOn] = useState('1');
  const [timezone, setTimezone] = useState('');
  const [defaultWeeklyOffsPerWeek, setDefaultWeeklyOffsPerWeek] = useState('1');
  const [nonOperatingWeekdaysCountTowardWeeklyOff, setNonOperating] = useState(false);
  const [generatorUsesBackupCover, setBackupCover] = useState(false);
  const [defaultCoverAllocationPercent, setDefaultCoverAllocation] = useState('50');
  const [maxRepairIterations, setMaxRepairIterations] = useState('50');
  const [suggestionsPerConflict, setSuggestionsPerConflict] = useState('3');
  const [autoRepairOnInputChange, setAutoRepair] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch('/api/v1/settings');
      if (!res.ok) {
        setError('Could not load settings.');
        return;
      }
      const json = await res.json();
      const s = json?.item as Settings;
      setSettings(s);
      setWeekStartsOn(String(s.weekStartsOn));
      setTimezone(s.timezone);
      setDefaultWeeklyOffsPerWeek(String(s.defaultWeeklyOffsPerWeek));
      setNonOperating(s.nonOperatingWeekdaysCountTowardWeeklyOff);
      setBackupCover(s.generatorUsesBackupCover);
      setDefaultCoverAllocation(String(s.defaultCoverAllocationPercent));
      setMaxRepairIterations(String(s.maxRepairIterations));
      setSuggestionsPerConflict(String(s.suggestionsPerConflict));
      setAutoRepair(s.autoRepairOnInputChange);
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

  const save = async () => {
    setSaving(true);
    setFormError(null);
    setSuccess(null);
    try {
      const body = {
        weekStartsOn: Number(weekStartsOn),
        timezone: timezone.trim(),
        defaultWeeklyOffsPerWeek: Number(defaultWeeklyOffsPerWeek),
        nonOperatingWeekdaysCountTowardWeeklyOff,
        generatorUsesBackupCover,
        defaultCoverAllocationPercent: Number(defaultCoverAllocationPercent),
        maxRepairIterations: Number(maxRepairIterations),
        suggestionsPerConflict: Number(suggestionsPerConflict),
        autoRepairOnInputChange,
      };
      const res = await apiFetch('/api/v1/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        setFormError(await readError(res));
        return;
      }
      const json = await res.json();
      const impact = Array.isArray(json?.impact) ? json.impact : [];
      setSuccess(
        impact.length > 0
          ? `Saved. ${impact
              .map((i: { label?: string }) => i.label ?? '')
              .filter(Boolean)
              .join('; ')}`
          : 'Saved.',
      );
      setSettings(json?.item ?? settings);
    } catch {
      setFormError('Network error. Try again.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="p-6">
        <Spinner label="Loading settings" />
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
      <h1 className="text-text text-2xl font-semibold">Settings</h1>

      <Card>
        {formError ? (
          <div className="mb-3">
            <Banner>{formError}</Banner>
          </div>
        ) : null}
        {success ? (
          <div className="mb-3">
            <Banner>{success}</Banner>
          </div>
        ) : null}
        <div className="space-y-4">
          <FormField id="set-weekstart" label="Week starts on" required>
            {(props) => (
              <Select
                {...props}
                options={[1, 2, 3, 4, 5, 6, 7].map((w) => ({
                  value: String(w),
                  label: WEEKDAY_LABELS[w] ?? '',
                }))}
                value={weekStartsOn}
                onChange={(e) => setWeekStartsOn(e.target.value)}
              />
            )}
          </FormField>
          <FormField id="set-timezone" label="Timezone" required>
            {(props) => (
              <TextInput
                {...props}
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
              />
            )}
          </FormField>
          <FormField id="set-weeklyoffs" label="Default weekly offs per week" required>
            {(props) => (
              <NumberInput
                {...props}
                value={defaultWeeklyOffsPerWeek}
                onChange={(e) => setDefaultWeeklyOffsPerWeek(e.target.value)}
                min={0}
              />
            )}
          </FormField>
          <Toggle
            id="set-nonop"
            label="Non-operating days count as weekly off"
            checked={nonOperatingWeekdaysCountTowardWeeklyOff}
            onChange={(e) => setNonOperating(e.target.checked)}
          />
          <Toggle
            id="set-backup"
            label="Generator may add backup cover"
            checked={generatorUsesBackupCover}
            onChange={(e) => setBackupCover(e.target.checked)}
          />
          <FormField id="set-coveralloc" label="Default cover allocation %" required>
            {(props) => (
              <NumberInput
                {...props}
                value={defaultCoverAllocationPercent}
                onChange={(e) => setDefaultCoverAllocation(e.target.value)}
                min={0}
                max={100}
              />
            )}
          </FormField>
          <FormField id="set-maxrepair" label="Maximum repair iterations" required>
            {(props) => (
              <NumberInput
                {...props}
                value={maxRepairIterations}
                onChange={(e) => setMaxRepairIterations(e.target.value)}
                min={0}
              />
            )}
          </FormField>
          <FormField id="set-suggestions" label="Suggestions per conflict" required>
            {(props) => (
              <NumberInput
                {...props}
                value={suggestionsPerConflict}
                onChange={(e) => setSuggestionsPerConflict(e.target.value)}
                min={0}
              />
            )}
          </FormField>
          <Toggle
            id="set-autorepair"
            label="Auto-repair after saved changes"
            checked={autoRepairOnInputChange}
            onChange={(e) => setAutoRepair(e.target.checked)}
          />
          <div className="flex justify-end">
            <Button onClick={save} loading={saving}>
              Save
            </Button>
          </div>
        </div>
      </Card>
    </div>
  );
}

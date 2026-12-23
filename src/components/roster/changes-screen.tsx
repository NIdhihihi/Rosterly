'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { apiFetch } from '@/lib/apiClient';
import { formatDateLabel } from '@/lib/date';
import type { CoverageStatus, ImpactReport } from '@/domain/types';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { Alert, Spinner } from '@/components/ui/feedback';
import { DateInput, Select } from '@/components/ui/inputs';
import { VerdictCard } from '@/components/roster/conflict';

interface Employee {
  id: string;
  fullName: string;
  employeeCode: string;
  isActive: boolean;
}

interface Process {
  id: string;
  name: string;
}

interface Brand {
  id: string;
  name: string;
}

type ChangeType = 'LEAVE_ADD' | 'UNAVAILABILITY_ADD';

interface SavedState {
  kind: 'leave' | 'unavailability';
  report: ImpactReport | null;
}

function coverageLabel(status: CoverageStatus): string {
  if (status === 'COVERED') return 'Covered';
  if (status === 'AT_MINIMUM') return 'At minimum';
  if (status === 'GAP') return 'Gap';
  return 'Not required';
}

function verdictSummary(
  verdict: ImpactReport['perBrandVerdicts'][number]['verdict'],
  count: number,
): string {
  if (verdict === 'MAINTAINED') return 'Coverage kept';
  if (verdict === 'DEGRADED') return `At minimum on ${count} day${count === 1 ? '' : 's'}`;
  return `Gap on ${count} day${count === 1 ? '' : 's'}`;
}

function ImpactView({
  report,
  processes,
  employees,
  brands,
}: {
  report: ImpactReport;
  processes: Process[];
  employees: Employee[];
  brands: Brand[];
}) {
  const processName = (id: string) => processes.find((process) => process.id === id)?.name ?? id;
  const employeeName = (id: string) =>
    employees.find((employee) => employee.id === id)?.fullName ?? id;
  const brandName = (id: string) => brands.find((brand) => brand.id === id)?.name ?? id;

  const affectedVerdicts = report.perBrandVerdicts.filter(
    (verdict) => verdict.verdict !== 'MAINTAINED' || verdict.reasons.length > 0,
  );
  const addedErrors = report.added.filter(
    (conflict) => conflict.severity === 'ERROR' && !conflict.isRollup,
  );
  const removedErrors = report.removed.filter(
    (conflict) => conflict.severity === 'ERROR' && !conflict.isRollup,
  );
  const addedShortfalls = addedErrors.filter(
    (conflict) => conflict.code === 'NO_COVERAGE' || conflict.code === 'BELOW_MINIMUM',
  );

  return (
    <div className="mt-4 space-y-4">
      <section aria-label="Brand verdicts">
        <h3 className="text-text text-sm font-semibold">Brand verdicts</h3>
        {affectedVerdicts.length === 0 ? (
          <p className="text-muted mt-2 text-sm">No brand coverage change.</p>
        ) : (
          <div className="mt-2 space-y-2">
            {affectedVerdicts.map((verdict) => (
              <VerdictCard
                key={verdict.brandId}
                brandName={verdict.brandName}
                verdict={verdict.verdict}
                summary={verdictSummary(verdict.verdict, verdict.reasons.length)}
                reasons={verdict.reasons.map(
                  (reason) =>
                    `${formatDateLabel(reason.date)} · ${processName(reason.processId)}: ${coverageLabel(reason.before)} → ${coverageLabel(reason.after)}`,
                )}
              />
            ))}
          </div>
        )}
      </section>

      <section aria-label="Conflict delta">
        <h3 className="text-text text-sm font-semibold">Conflict delta</h3>
        <p className="text-muted mt-1 text-sm">
          {removedErrors.length} {removedErrors.length === 1 ? 'error' : 'errors'} removed ·{' '}
          {addedErrors.length} added · {report.unchangedCount} unchanged
        </p>
        {addedShortfalls.length === 0 ? (
          <p className="text-muted mt-1 text-sm">No new shortfalls.</p>
        ) : (
          <div className="mt-2">
            <p className="text-text text-xs font-semibold">New shortfalls</p>
            <ul className="text-muted mt-1 list-disc pl-5 text-sm">
              {addedShortfalls.map((conflict) => (
                <li key={conflict.id}>{conflict.explanation}</li>
              ))}
            </ul>
          </div>
        )}
        {addedErrors.length > addedShortfalls.length ? (
          <div className="mt-2">
            <p className="text-text text-xs font-semibold">Other added errors</p>
            <ul className="text-muted mt-1 list-disc pl-5 text-sm">
              {addedErrors
                .filter(
                  (conflict) =>
                    conflict.code !== 'NO_COVERAGE' && conflict.code !== 'BELOW_MINIMUM',
                )
                .map((conflict) => (
                  <li key={conflict.id}>{conflict.explanation}</li>
                ))}
            </ul>
          </div>
        ) : null}
      </section>

      {report.crossBrand.length > 0 ? (
        <section aria-label="Cross-brand effects">
          <h3 className="text-text text-sm font-semibold">Cross-brand effects</h3>
          <ul className="text-muted mt-1 list-disc pl-5 text-sm">
            {report.crossBrand.map((effect) => (
              <li key={`${effect.date}-${effect.employeeId}`}>
                {formatDateLabel(effect.date)} · {employeeName(effect.employeeId)} affects{' '}
                {effect.brandIds.map(brandName).join(', ')}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}

export function ChangesScreen({ month }: { month: string }) {
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [processes, setProcesses] = useState<Process[]>([]);
  const [brands, setBrands] = useState<Brand[]>([]);
  const [employeeId, setEmployeeId] = useState('');
  const [changeType, setChangeType] = useState<ChangeType>('LEAVE_ADD');
  const [startDate, setStartDate] = useState(`${month}-01`);
  const [endDate, setEndDate] = useState(`${month}-01`);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [previewed, setPreviewed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [impact, setImpact] = useState<ImpactReport | null>(null);
  const [saved, setSaved] = useState<SavedState | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [employeesRes, processesRes, brandsRes] = await Promise.all([
        apiFetch('/api/v1/employees'),
        apiFetch('/api/v1/processes'),
        apiFetch('/api/v1/brands'),
      ]);
      if (employeesRes.ok) {
        const json = (await employeesRes.json()) as { items: Employee[] };
        const active = (json.items ?? []).filter((employee) => employee.isActive);
        setEmployees(active);
        setEmployeeId((current) => current || active[0]?.id || '');
      }
      if (processesRes.ok) {
        const json = (await processesRes.json()) as { items: Process[] };
        setProcesses(Array.isArray(json.items) ? json.items : []);
      }
      if (brandsRes.ok) {
        const json = (await brandsRes.json()) as { items: Brand[] };
        setBrands(Array.isArray(json.items) ? json.items : []);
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

  const resetResult = () => {
    setPreviewed(false);
    setImpact(null);
    setSaved(null);
  };

  const preview = async () => {
    setError(null);
    resetResult();
    if (!employeeId || !startDate) {
      setError('Choose an employee and date range.');
      return;
    }
    if (changeType === 'LEAVE_ADD' && !endDate) {
      setError('Choose an end date.');
      return;
    }
    const change =
      changeType === 'LEAVE_ADD'
        ? {
            type: 'LEAVE_ADD',
            payload: {
              employeeId,
              startDate,
              endDate,
              status: 'APPROVED',
              reason: null,
            },
          }
        : {
            type: 'UNAVAILABILITY_ADD',
            payload: {
              employeeId,
              date: startDate,
              reason: null,
            },
          };
    try {
      const response = await apiFetch('/api/v1/impact-preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ month, change }),
      });
      if (!response.ok) {
        const json = (await response.json().catch(() => null)) as {
          error?: { message?: string };
        } | null;
        setError(json?.error?.message ?? 'Could not preview the change.');
        return;
      }
      const json = (await response.json()) as { impact: ImpactReport };
      setImpact(json.impact);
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
      const response =
        changeType === 'LEAVE_ADD'
          ? await apiFetch('/api/v1/leaves', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                employeeId,
                startDate,
                endDate,
                status: 'APPROVED',
                reason: null,
              }),
            })
          : await apiFetch('/api/v1/unavailability', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ employeeId, date: startDate, reason: null }),
            });
      if (!response.ok) {
        const json = (await response.json().catch(() => null)) as {
          error?: { message?: string };
        } | null;
        setError(json?.error?.message ?? 'Could not save the change.');
        return;
      }
      const json = (await response.json()) as {
        impact?: Array<{ month: string; impact: ImpactReport }>;
      };
      setSaved({
        kind: changeType === 'LEAVE_ADD' ? 'leave' : 'unavailability',
        report: json.impact?.[0]?.impact ?? null,
      });
      setPreviewed(false);
      setImpact(null);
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
    <div className="space-y-4 p-4 md:p-6">
      <h1 className="text-text text-2xl font-semibold">Changes — {month}</h1>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Card>
          <CardTitle>Pick a change</CardTitle>
          {error ? (
            <Alert tone="error" title="Change not completed">
              {error}
            </Alert>
          ) : null}
          <div className="mt-3 space-y-3">
            <Select
              id="change-type"
              aria-label="Change type"
              value={changeType}
              onChange={(event) => {
                setChangeType(event.target.value as ChangeType);
                resetResult();
              }}
              options={[
                { value: 'LEAVE_ADD', label: 'Approved leave' },
                { value: 'UNAVAILABILITY_ADD', label: 'Unavailability' },
              ]}
            />
            <Select
              id="change-employee"
              aria-label="Employee"
              value={employeeId}
              onChange={(event) => {
                setEmployeeId(event.target.value);
                resetResult();
              }}
              options={employees.map((employee) => ({
                value: employee.id,
                label: `${employee.fullName} · ${employee.employeeCode}`,
              }))}
            />
            {changeType === 'LEAVE_ADD' ? (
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
                      resetResult();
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
                      resetResult();
                    }}
                  />
                </label>
              </div>
            ) : (
              <label className="text-text text-sm">
                Date
                <DateInput
                  id="change-date"
                  value={startDate}
                  min={`${month}-01`}
                  max={`${month}-31`}
                  onChange={(event) => {
                    setStartDate(event.target.value);
                    resetResult();
                  }}
                />
              </label>
            )}
            <Button onClick={preview}>Preview</Button>
          </div>
        </Card>

        <Card>
          <CardTitle>Impact preview</CardTitle>
          {saved ? (
            <div className="mt-3">
              <Alert
                tone="success"
                title={saved.kind === 'leave' ? 'Leave saved' : 'Unavailability saved'}
              >
                <span>The roster is now DRAFT.</span>{' '}
                <Link href={`/rosters/${month}/conflicts`} className="underline underline-offset-2">
                  View conflicts
                </Link>
              </Alert>
              {saved.report ? (
                <ImpactView
                  report={saved.report}
                  processes={processes}
                  employees={employees}
                  brands={brands}
                />
              ) : null}
            </div>
          ) : !previewed || !impact ? (
            <p className="text-muted mt-3 text-sm">Preview a change before saving.</p>
          ) : (
            <div className="mt-3">
              <p className="text-muted text-sm">Preview ready</p>
              <ImpactView
                report={impact}
                processes={processes}
                employees={employees}
                brands={brands}
              />
              <Button className="mt-3" onClick={save} loading={saving} disabled={!previewed}>
                {changeType === 'LEAVE_ADD' ? 'Save approved leave' : 'Save unavailability'}
              </Button>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}

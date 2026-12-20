'use client';

import Link from 'next/link';
import { useState } from 'react';
import type { ReactNode } from 'react';
import type { Conflict } from '@/domain/types';
import {
  CheckIcon,
  DownloadIcon,
  FilterIcon,
  HistoryIcon,
  InfoIcon,
  PlusIcon,
  SearchIcon,
  WarningIcon,
} from '@/components/icons';
import { Button, IconButton, LinkButton } from '@/components/ui/button';
import { ErrorSummary, FormField } from '@/components/ui/field';
import {
  Checkbox,
  DateInput,
  MonthInput,
  NumberInput,
  SearchInput,
  Select,
  TextArea,
  TextInput,
  TimeInput,
  Toggle,
  WeekdaySelect,
} from '@/components/ui/inputs';
import {
  CoverageBadge,
  DayStatusBadge,
  OriginMark,
  SeverityBadge,
  VerdictBadge,
  dayStatusLabel,
} from '@/components/ui/badge';
import { Card, CardTitle, StatCard } from '@/components/ui/card';
import {
  SortableHeader,
  Pagination,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
} from '@/components/ui/table';
import { Breadcrumb, FilterChip, SegmentedControl, Tabs } from '@/components/ui/tabs';
import { ConfirmDialog, Drawer, Modal } from '@/components/ui/overlay';
import { Alert, Banner, EmptyState, Skeleton, Spinner, Toast } from '@/components/ui/feedback';
import { Tooltip } from '@/components/ui/tooltip';
import { AuditList } from '@/components/ui/audit-list';
import {
  CoverageLegend,
  DayHeader,
  Legend,
  MiniCoverageCell,
  RosterCell,
  RowHeader,
} from '@/components/roster/cell';
import {
  CauseList,
  ConflictCard,
  DeltaSummary,
  SuggestionCard,
  VerdictCard,
} from '@/components/roster/conflict';
import type { CoverageStatus, DayStatus } from '@/domain/types';

const WEEKDAY_LABELS: Record<number, string> = {
  1: 'Mon',
  2: 'Tue',
  3: 'Wed',
  4: 'Thu',
  5: 'Fri',
  6: 'Sat',
  7: 'Sun',
};

const DAY_STATUSES: DayStatus[] = [
  'WORKING',
  'WEEKLY_OFF',
  'PUBLIC_HOLIDAY',
  'LEAVE',
  'COMP_OFF',
  'UNAVAILABLE',
  'NON_OPERATING',
];

const COVERAGE_STATUSES: CoverageStatus[] = ['GAP', 'AT_MINIMUM', 'COVERED', 'NOT_REQUIRED'];

const sampleConflict: Conflict = {
  id: 'sample-conflict',
  code: 'BELOW_MINIMUM',
  severity: 'ERROR',
  isRollup: false,
  scope: { date: '2026-12-10', processId: 'process-a', brandId: 'brand-a' },
  requirementRef: 'requirement-a',
  causes: [{ type: 'LEAVE', employeeId: 'employee-a' }],
  explanationKey: 'conflict.belowMinimum',
  explanationParams: { required: 2, available: 1 },
  explanation: 'Need 2 people, 1 is available.',
  suggestions: [
    {
      type: 'BACKUP_COVER',
      summaryKey: 'suggestion.backupCover',
      summaryParams: {},
      request: { method: 'POST', path: '/api/v1/rosters/2026-12/covers' },
      delta: {
        added: { errors: 0, warnings: 0 },
        removed: { errors: 1, warnings: 0 },
        unchanged: 2,
      },
    },
    {
      type: 'MANUAL_ESCALATION',
      summaryKey: 'suggestion.manualEscalation',
      summaryParams: {},
      request: null,
    },
  ],
};

function Section({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <section className="border-border border-t py-6">
      <h2 className="text-text text-xl font-semibold">{title}</h2>
      {note ? <p className="text-muted mt-1 text-sm">{note}</p> : null}
      <div className="mt-4 space-y-4">{children}</div>
    </section>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid gap-2 md:grid-cols-[160px_1fr] md:items-start">
      <p className="text-muted text-xs font-semibold tracking-wide uppercase">{label}</p>
      <div className="flex flex-wrap items-center gap-2">{children}</div>
    </div>
  );
}

export function DesignGallery() {
  const [tab, setTab] = useState('company');
  const [segmented, setSegmented] = useState('draft');
  const [chip, setChip] = useState('all');
  const [weekdays, setWeekdays] = useState<number[]>([1, 2, 3]);
  const [modalOpen, setModalOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc' | null>('asc');

  return (
    <main className="mx-auto max-w-6xl px-4 py-8">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-text text-2xl font-semibold">Design system</h1>
          <p className="text-muted mt-1 text-sm">
            Every component in default, hover, focus, disabled, loading and error states. Tokens
            come from <code>docs/DESIGN.md</code> section 6. This page is for development only.
          </p>
        </div>
        <Breadcrumb items={[{ label: 'Home', href: '/' }, { label: 'Design' }]} />
      </header>

      <Banner>
        Open demo workspace. Data is fictional and anyone with the link can change it.
      </Banner>

      <Section
        title="Buttons"
        note="Primary, secondary, ghost and danger, plus icon buttons and links."
      >
        <Row label="Default">
          <Button>Generate roster</Button>
          <Button variant="secondary">Cancel</Button>
          <Button variant="ghost">View all</Button>
          <Button variant="danger">Unpublish</Button>
        </Row>
        <Row label="Small">
          <Button size="sm">Apply</Button>
          <Button size="sm" variant="secondary">
            Reload
          </Button>
        </Row>
        <Row label="Disabled">
          <Button disabled>Publish</Button>
          <Button variant="secondary" disabled>
            Publish
          </Button>
          <Button variant="ghost" disabled>
            Publish
          </Button>
        </Row>
        <Row label="Loading">
          <Button loading>Generating</Button>
          <Button variant="secondary" loading>
            Saving
          </Button>
        </Row>
        <Row label="Icon buttons">
          <IconButton label="Export CSV">
            <DownloadIcon />
          </IconButton>
          <IconButton label="History">
            <HistoryIcon />
          </IconButton>
          <IconButton label="Filters">
            <FilterIcon />
          </IconButton>
          <IconButton label="Add cover" variant="secondary">
            <PlusIcon />
          </IconButton>
        </Row>
        <Row label="Links">
          <LinkButton href="/">Open the roster</LinkButton>
          <Link href="/" className="text-primary text-sm underline underline-offset-2">
            How generation works
          </Link>
        </Row>
        <Row label="Tooltip">
          <Tooltip content="5 errors block publishing">
            <Button variant="secondary">Publish (hover or focus)</Button>
          </Tooltip>
        </Row>
      </Section>

      <Section
        title="Inputs"
        note="Labels sit above, hints below. Errors link with aria-describedby."
      >
        <div className="grid gap-4 md:grid-cols-2">
          <FormField id="gallery-text" label="Full name" hint="As shown on the team list" required>
            {(props) => <TextInput {...props} placeholder="Employee name" />}
          </FormField>
          <FormField id="gallery-error" label="Employee code" error="Code is already in use">
            {(props) => <TextInput {...props} defaultValue="EMP-01" />}
          </FormField>
          <FormField id="gallery-date" label="Date">
            {(props) => <DateInput {...props} defaultValue="2026-12-10" />}
          </FormField>
          <FormField id="gallery-month" label="Month">
            {(props) => <MonthInput {...props} defaultValue="2026-12" />}
          </FormField>
          <FormField id="gallery-number" label="Minimum staff" hint="0 to 100">
            {(props) => <NumberInput {...props} defaultValue={2} min={0} max={100} />}
          </FormField>
          <FormField id="gallery-time" label="Shift start">
            {(props) => <TimeInput {...props} defaultValue="09:00" />}
          </FormField>
          <FormField id="gallery-select" label="Brand">
            {(props) => (
              <Select
                {...props}
                options={[
                  { value: 'brand-a', label: 'Brand A' },
                  { value: 'brand-b', label: 'Brand B' },
                ]}
                defaultValue="brand-a"
              />
            )}
          </FormField>
          <FormField
            id="gallery-select-empty"
            label="Process"
            hint="Disabled until a brand is picked"
          >
            {(props) => (
              <Select {...props} options={[]} placeholder="Pick a brand first" disabled />
            )}
          </FormField>
          <FormField id="gallery-weekdays" label="Fixed weekly offs" hint="Pick one or more days">
            {(props) => (
              <WeekdaySelect
                {...props}
                value={weekdays}
                onChange={setWeekdays}
                labels={WEEKDAY_LABELS}
              />
            )}
          </FormField>
          <FormField id="gallery-search" label="Search employees">
            {(props) => <SearchInput {...props} />}
          </FormField>
          <FormField id="gallery-textarea" label="Reason">
            {(props) => <TextArea {...props} placeholder="Optional note for the manager" />}
          </FormField>
          <div className="flex flex-col gap-3">
            <Checkbox id="gallery-checkbox" label="Backup only" hint="No regular assignment" />
            <Toggle id="gallery-toggle" label="Auto-repair after saved changes" />
            <Toggle
              id="gallery-toggle-disabled"
              label="Generator may add backup cover"
              hint="Disabled state"
              disabled
            />
          </div>
        </div>
      </Section>

      <Section title="Form errors" note="The summary takes focus on a failed submit.">
        <ErrorSummary
          items={[
            { id: 'gallery-text', message: 'Full name is required' },
            { id: 'gallery-error', message: 'Employee code is already in use' },
          ]}
        />
      </Section>

      <Section title="Status badges" note="Status always has text or an icon, never colour alone.">
        <Row label="Day status">
          {DAY_STATUSES.map((status) => (
            <span key={status} className="text-muted flex items-center gap-1.5 text-xs">
              <DayStatusBadge status={status} showLabel />
              <span className="sr-only">{dayStatusLabel(status)}</span>
            </span>
          ))}
        </Row>
        <Row label="Coverage">
          {COVERAGE_STATUSES.map((status) => (
            <CoverageBadge key={status} status={status} />
          ))}
        </Row>
        <Row label="Severity">
          <SeverityBadge severity="ERROR" />
          <SeverityBadge severity="WARNING" />
          <SeverityBadge severity="INFO" />
        </Row>
        <Row label="Verdict">
          <VerdictBadge verdict="MAINTAINED" />
          <VerdictBadge verdict="DEGRADED" />
          <VerdictBadge verdict="BREACHED" />
        </Row>
        <Row label="Origin marks">
          <OriginMark origin="MANUAL" />
          <OriginMark origin="INPUT_LOCKED" />
          <OriginMark origin="GENERATED" />
        </Row>
      </Section>

      <Section title="Navigation" note="Tabs, segmented control, filter chips and breadcrumb.">
        <Tabs
          label="Roster views"
          activeId={tab}
          onChange={setTab}
          items={[
            { id: 'company', label: 'Company' },
            { id: 'pod', label: 'Pod' },
            { id: 'brand', label: 'Brand' },
            { id: 'process', label: 'Process' },
            { id: 'employee', label: 'Employee' },
          ]}
        />
        <Row label="Segmented">
          <SegmentedControl
            label="Roster status"
            value={segmented}
            onChange={setSegmented}
            options={[
              { id: 'draft', label: 'DRAFT' },
              { id: 'published', label: 'PUBLISHED' },
            ]}
          />
        </Row>
        <Row label="Chips">
          <FilterChip label="All" selected={chip === 'all'} onClick={() => setChip('all')} />
          <FilterChip
            label="Errors"
            count={5}
            selected={chip === 'errors'}
            onClick={() => setChip('errors')}
          />
          <FilterChip
            label="Warnings"
            count={1}
            selected={chip === 'warnings'}
            onClick={() => setChip('warnings')}
          />
          <FilterChip
            label="Info"
            count={12}
            selected={chip === 'info'}
            onClick={() => setChip('info')}
          />
        </Row>
      </Section>

      <Section title="Cards and stats">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard label="Errors" value={5} hint="block publishing" tone="error" />
          <StatCard label="Warnings" value={1} hint="review" tone="warn" />
          <StatCard label="Info" value={12} hint="risk" tone="info" />
          <StatCard label="Days planned" value={31} hint="December 2026" />
        </div>
        <Card>
          <CardTitle>Coverage on 10 Dec 2026</CardTitle>
          <p className="text-muted mt-1 text-sm">Brand A has a gap. Brand B is at minimum.</p>
        </Card>
      </Section>

      <Section title="Table" note="Sticky header, sortable column, cursor pagination.">
        <Table caption="Sample employees">
          <TableHead>
            <TableRow>
              <SortableHeader
                label="Employee"
                direction={sortDirection}
                onSort={() => setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc')}
              />
              <TableCell as="th">Pod</TableCell>
              <TableCell as="th">Policy</TableCell>
              <TableCell as="th">Status</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            <TableRow>
              <TableCell>Employee A</TableCell>
              <TableCell>Pod A</TableCell>
              <TableCell>Fixed days</TableCell>
              <TableCell>
                <DayStatusBadge status="WORKING" showLabel />
              </TableCell>
            </TableRow>
            <TableRow>
              <TableCell>Employee B</TableCell>
              <TableCell>Pod A</TableCell>
              <TableCell>Flexible</TableCell>
              <TableCell>
                <CoverageBadge status="AT_MINIMUM" />
              </TableCell>
            </TableRow>
            <TableRow className="opacity-60">
              <TableCell>Employee C (loading row)</TableCell>
              <TableCell>
                <Skeleton />
              </TableCell>
              <TableCell>
                <Skeleton />
              </TableCell>
              <TableCell>
                <Skeleton />
              </TableCell>
            </TableRow>
          </TableBody>
        </Table>
        <Pagination
          pageLabel="1–3 of 34"
          hasPrev={false}
          hasNext
          onPrev={() => {}}
          onNext={() => {}}
        />
        <AuditList
          items={[
            {
              id: 'audit-1',
              kind: 'GENERATE',
              summary: 'Generated December 2026 in FULL mode',
              createdAt: '10 Dec 2026, 09:12',
            },
            {
              id: 'audit-2',
              kind: 'INPUT_CHANGE',
              summary: 'Leave saved for Employee A',
              createdAt: '10 Dec 2026, 10:04',
            },
          ]}
        />
      </Section>

      <Section title="Roster grid" note="Cells, headers, legend and coverage cells.">
        <div className="flex flex-wrap items-center gap-2">
          <DayHeader dayLabel="10" weekdayLabel="Th" />
          <DayHeader dayLabel="11" weekdayLabel="Fr" />
          <DayHeader dayLabel="12" weekdayLabel="Sa" />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <RowHeader name="Employee A" code="EMP-01" podLabel="Pod A" />
          <RosterCell
            employeeName="Employee A"
            dateLabel="10 Dec 2026"
            status="WORKING"
            origin="MANUAL"
          />
          <RosterCell
            employeeName="Employee A"
            dateLabel="11 Dec 2026"
            status="WEEKLY_OFF"
            origin="GENERATED"
          />
          <RosterCell
            employeeName="Employee A"
            dateLabel="12 Dec 2026"
            status="LEAVE"
            origin="INPUT_LOCKED"
            hasCover
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <RowHeader name="Employee B" code="EMP-02" podLabel="Pod B" tag="Backup only" />
          <RosterCell
            employeeName="Employee B"
            dateLabel="10 Dec 2026"
            status="NON_OPERATING"
            origin="INPUT_LOCKED"
          />
          <RosterCell
            employeeName="Employee B"
            dateLabel="11 Dec 2026"
            status="COMP_OFF"
            origin="INPUT_LOCKED"
          />
          <RosterCell
            employeeName="Employee B"
            dateLabel="12 Dec 2026"
            status="PUBLIC_HOLIDAY"
            origin="INPUT_LOCKED"
          />
        </div>
        <Row label="Coverage">
          <MiniCoverageCell have={1} need={2} status="GAP" />
          <MiniCoverageCell have={2} need={2} status="AT_MINIMUM" />
          <MiniCoverageCell have={3} need={2} status="COVERED" />
          <MiniCoverageCell have={0} need={0} status="NOT_REQUIRED" />
        </Row>
        <Legend />
        <CoverageLegend />
      </Section>

      <Section
        title="Overlays"
        note="Drawer on desktop, bottom sheet on mobile. Focus is trapped and returned."
      >
        <Row label="Triggers">
          <Button variant="secondary" onClick={() => setDrawerOpen(true)}>
            Open day inspector
          </Button>
          <Button variant="secondary" onClick={() => setModalOpen(true)}>
            Open generate dialog
          </Button>
          <Button variant="danger" onClick={() => setConfirmOpen(true)}>
            Unpublish roster
          </Button>
        </Row>
        <Drawer
          open={drawerOpen}
          onClose={() => setDrawerOpen(false)}
          title="Employee A · 10 Dec 2026"
          footer={
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setDrawerOpen(false)}>
                Close
              </Button>
              <Button onClick={() => setDrawerOpen(false)}>Set weekly off</Button>
            </div>
          }
        >
          <p className="text-text text-sm">Working · set by you</p>
          <p className="text-muted mt-2 text-sm">
            Process A · Brand A · 09:00–18:00 · 100% allocation.
          </p>
          <p className="rounded-card border-border bg-bg text-muted mt-3 border p-3 text-xs">
            This day comes from approved input or the calendar. Change it in Availability or
            configure a requirement override.
          </p>
        </Drawer>
        <Modal
          open={modalOpen}
          onClose={() => setModalOpen(false)}
          title="Generate roster"
          description="December 2026 · FULL mode rebuilds every non-locked day."
          footer={
            <>
              <Button variant="secondary" onClick={() => setModalOpen(false)}>
                Cancel
              </Button>
              <Button onClick={() => setModalOpen(false)}>Generate</Button>
            </>
          }
        />
        <ConfirmDialog
          open={confirmOpen}
          onClose={() => setConfirmOpen(false)}
          onConfirm={() => setConfirmOpen(false)}
          title="Unpublish December 2026?"
          description="The roster returns to DRAFT and can be edited again."
          confirmLabel="Unpublish"
          danger
        />
      </Section>

      <Section title="Feedback" note="Alerts, toast, banner, loading and empty states.">
        <Alert tone="info" title="Roster saved">
          December 2026 returned to DRAFT (rev 5).
        </Alert>
        <Alert tone="warning" title="Too many requests">
          Try again in 30 seconds.
        </Alert>
        <Alert tone="error" title="Publish blocked">
          5 errors must be fixed first. Request id a1b2c3d4.
        </Alert>
        <Alert tone="success" title="Published">
          December 2026 is published at revision 6.
        </Alert>
        <div className="max-w-md">
          <Toast
            message="1 error removed · 0 added"
            action={
              <Button size="sm" variant="ghost">
                View conflicts
              </Button>
            }
          />
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <Spinner />
          <Skeleton className="w-48" lines={3} />
        </div>
        <EmptyState
          title="No conflicts for December 2026."
          description="Every process meets its minimum coverage."
          action={
            <Button variant="secondary">
              <CheckIcon />
              View roster
            </Button>
          }
        />
        <EmptyState
          title="Something went wrong"
          description="The request failed. Request id a1b2c3d4."
          action={
            <Button variant="secondary">
              <InfoIcon />
              Retry
            </Button>
          }
        />
        <Row label="Icons">
          <WarningIcon className="text-warn h-5 w-5" />
          <InfoIcon className="text-info h-5 w-5" />
          <CheckIcon className="text-ok h-5 w-5" />
          <SearchIcon className="text-muted h-5 w-5" />
        </Row>
      </Section>

      <Section title="Conflicts" note="Conflict card, causes, suggestions and verdicts.">
        <ConflictCard
          conflict={sampleConflict}
          scopeText="Brand A · Process A · 10 Dec 2026"
          causes={['Employee A — Leave', 'Employee C — Not assigned']}
          suggestionTexts={[
            'Cover by Employee B (same pod, backup only), 50% allocation, removes 1 error.',
            'No automatic fix. Decide who should cover this day.',
          ]}
          onApply={() => {}}
        />
        <CauseList causes={['Employee A — Leave']} />
        <SuggestionCard
          index={1}
          type="BACKUP_COVER"
          text="Cover by Employee B, 50% allocation."
          delta={{
            added: { errors: 0, warnings: 0 },
            removed: { errors: 1, warnings: 0 },
            unchanged: 2,
          }}
          onApply={() => {}}
        />
        <SuggestionCard
          index={2}
          type="MANUAL_ESCALATION"
          text="No automatic fix. Decide who should cover this day."
          applyDisabledReason="A person must decide this change."
        />
        <DeltaSummary
          delta={{
            added: { errors: 1, warnings: 0 },
            removed: { errors: 0, warnings: 1 },
            unchanged: 4,
          }}
        />
        <div className="grid gap-3 md:grid-cols-3">
          <VerdictCard
            brandName="Brand A"
            verdict="MAINTAINED"
            summary="Coverage kept"
            reasons={[]}
          />
          <VerdictCard
            brandName="Brand B"
            verdict="DEGRADED"
            summary="At minimum on 2 days"
            reasons={['10 Dec: Process A dropped from covered to at minimum']}
          />
          <VerdictCard
            brandName="Brand C"
            verdict="BREACHED"
            summary="Gap on 1 day"
            reasons={['11 Dec: Process C dropped from covered to gap']}
          />
        </div>
      </Section>

      <footer className="border-border text-muted border-t py-6 text-xs">
        Tokens: bg, surface, border, text, muted, primary, error, warn, ok, info and the day status
        pairs. Components never use raw colours.
      </footer>
    </main>
  );
}

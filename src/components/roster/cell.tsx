import type { CoverageStatus, DayStatus, Origin } from '@/domain/types';
import { cn } from '@/utils/cn';
import {
  CoverageBadge,
  DayStatusBadge,
  OriginMark,
  dayStatusLabel,
  dayStatusShort,
} from '@/components/ui/badge';
import { PlusIcon } from '@/components/icons';

export interface RosterCellProps {
  employeeName: string;
  /** Human date, for example "10 Dec 2026". Comes from the caller. */
  dateLabel: string;
  status: DayStatus;
  origin: Origin;
  hasCover?: boolean;
  onOpen?: () => void;
}

function originSuffix(origin: Origin): string {
  if (origin === 'MANUAL') return ', set by you';
  if (origin === 'INPUT_LOCKED') return ', locked';
  return '';
}

/** Shared accessible name for one day cell across the roster views. */
export function rosterCellLabel(
  employeeName: string,
  dateLabel: string,
  status: DayStatus,
  origin: Origin,
  hasCover = false,
): string {
  return `${employeeName}, ${dateLabel}, ${dayStatusLabel(status)}${originSuffix(origin)}${
    hasCover ? ', has a cover' : ''
  }, marked ${dayStatusShort(status)}`;
}

/** One day cell. The accessible name carries employee, date, status and origin. */
export function RosterCell({
  employeeName,
  dateLabel,
  status,
  origin,
  hasCover = false,
  onOpen,
}: RosterCellProps) {
  const label = rosterCellLabel(employeeName, dateLabel, status, origin, hasCover);

  return (
    <button
      type="button"
      aria-label={label}
      aria-haspopup="dialog"
      onClick={onOpen}
      className={cn(
        'border-border/60 relative flex h-9 w-10 items-center justify-center gap-0.5 rounded-[4px] border text-xs font-semibold',
        status === 'WEEKLY_OFF' && 'hatch',
        status === 'WORKING' && 'bg-day-working-bg text-day-working-fg',
        status === 'WEEKLY_OFF' && 'bg-day-weekly-off-bg text-day-weekly-off-fg',
        status === 'PUBLIC_HOLIDAY' && 'bg-day-public-holiday-bg text-day-public-holiday-fg',
        status === 'LEAVE' && 'bg-day-leave-bg text-day-leave-fg',
        status === 'COMP_OFF' && 'bg-day-comp-off-bg text-day-comp-off-fg',
        status === 'UNAVAILABLE' && 'bg-day-unavailable-bg text-day-unavailable-fg',
        status === 'NON_OPERATING' && 'bg-day-non-operating-bg text-day-non-operating-fg',
      )}
    >
      <span aria-hidden="true">{dayStatusShort(status)}</span>
      <span aria-hidden="true" className="absolute right-0.5 bottom-0.5">
        <OriginMark origin={origin} />
      </span>
      {hasCover ? (
        <span
          aria-hidden="true"
          className="bg-primary absolute top-0.5 right-0.5 flex h-3.5 w-3.5 items-center justify-center rounded-full text-white"
        >
          <PlusIcon className="h-2.5 w-2.5" />
        </span>
      ) : null}
    </button>
  );
}

/** Compact coverage cell: "have/need" plus status text, never colour alone. */
export function MiniCoverageCell({
  have,
  need,
  status,
}: {
  have: number;
  need: number;
  status: CoverageStatus;
}) {
  if (status === 'NOT_REQUIRED') {
    return (
      <span className="border-border/60 text-muted inline-flex h-7 min-w-10 items-center justify-center rounded-[4px] border text-xs">
        <span aria-hidden="true">–</span>
        <span className="sr-only">Not required</span>
      </span>
    );
  }

  return (
    <span
      className={cn(
        'border-border/60 inline-flex h-7 min-w-10 items-center justify-center gap-1 rounded-[4px] border px-1 text-xs font-medium tabular-nums',
        status === 'GAP' && 'bg-error-bg text-error',
        status === 'AT_MINIMUM' && 'bg-warn-bg text-warn',
        status === 'COVERED' && 'bg-ok-bg text-ok',
      )}
    >
      <span aria-hidden="true">
        {have}/{need}
      </span>
      <span className="sr-only">
        {have} available of {need} needed,{' '}
        {status === 'GAP' ? 'gap' : status === 'AT_MINIMUM' ? 'at minimum' : 'covered'}
      </span>
    </span>
  );
}

export function DayHeader({ dayLabel, weekdayLabel }: { dayLabel: string; weekdayLabel: string }) {
  return (
    <div className="flex w-10 flex-col items-center text-xs">
      <span className="text-text font-semibold">{dayLabel}</span>
      <span aria-hidden="true" className="text-muted">
        {weekdayLabel}
      </span>
      <span className="sr-only">{weekdayLabel}</span>
    </div>
  );
}

export function RowHeader({
  name,
  code,
  podLabel,
  tag,
}: {
  name: string;
  code: string;
  podLabel?: string;
  tag?: string;
}) {
  return (
    <div className="bg-surface sticky left-0 z-10 w-[140px] pr-2">
      <p className="text-text truncate text-sm font-medium">{name}</p>
      <p className="text-muted truncate text-xs">
        {code}
        {podLabel ? ` · ${podLabel}` : ''}
      </p>
      {tag ? (
        <span className="bg-bg text-muted mt-0.5 inline-flex rounded-full px-1.5 text-[11px]">
          {tag}
        </span>
      ) : null}
    </div>
  );
}

const LEGEND_ORDER: DayStatus[] = [
  'WORKING',
  'WEEKLY_OFF',
  'PUBLIC_HOLIDAY',
  'LEAVE',
  'COMP_OFF',
  'UNAVAILABLE',
  'NON_OPERATING',
];

export function Legend({ className }: { className?: string }) {
  return (
    <ul className={cn('text-muted flex flex-wrap items-center gap-3 text-xs', className)}>
      {LEGEND_ORDER.map((status) => (
        <li key={status} className="flex items-center gap-1.5">
          <DayStatusBadge status={status} />
          <span>{dayStatusLabel(status)}</span>
        </li>
      ))}
    </ul>
  );
}

export function CoverageLegend() {
  return (
    <ul className="text-muted flex flex-wrap items-center gap-3 text-xs">
      {(['GAP', 'AT_MINIMUM', 'COVERED', 'NOT_REQUIRED'] as CoverageStatus[]).map((status) => (
        <li key={status}>
          <CoverageBadge status={status} />
        </li>
      ))}
    </ul>
  );
}

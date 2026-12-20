import type { ReactNode } from 'react';
import type { CoverageStatus, DayStatus, ImpactVerdict, Severity } from '@/domain/types';
import { cn } from '@/utils/cn';
import {
  CheckIcon,
  CrossIcon,
  InfoIcon,
  LockIcon,
  PencilIcon,
  WarningIcon,
} from '@/components/icons';

export function Badge({
  children,
  className,
  title,
}: {
  children: ReactNode;
  className?: string;
  title?: string;
}) {
  return (
    <span
      title={title}
      className={cn(
        'inline-flex items-center gap-1 rounded-full border border-transparent px-2 py-0.5 text-xs font-medium whitespace-nowrap',
        className,
      )}
    >
      {children}
    </span>
  );
}

interface DayStatusMeta {
  short: string;
  label: string;
  className: string;
}

const DAY_STATUS: Record<DayStatus, DayStatusMeta> = {
  WORKING: {
    short: 'W',
    label: 'Working',
    className: 'bg-day-working-bg text-day-working-fg',
  },
  WEEKLY_OFF: {
    short: 'OFF',
    label: 'Weekly off',
    className: 'bg-day-weekly-off-bg text-day-weekly-off-fg hatch',
  },
  PUBLIC_HOLIDAY: {
    short: 'HOL',
    label: 'Public holiday',
    className: 'bg-day-public-holiday-bg text-day-public-holiday-fg',
  },
  LEAVE: {
    short: 'LV',
    label: 'Leave',
    className: 'bg-day-leave-bg text-day-leave-fg',
  },
  COMP_OFF: {
    short: 'CO',
    label: 'Comp-off',
    className: 'bg-day-comp-off-bg text-day-comp-off-fg',
  },
  UNAVAILABLE: {
    short: 'UN',
    label: 'Unavailable',
    className: 'bg-day-unavailable-bg text-day-unavailable-fg',
  },
  NON_OPERATING: {
    short: '\u2013',
    label: 'Non-operating',
    className: 'bg-day-non-operating-bg text-day-non-operating-fg',
  },
};

export function dayStatusLabel(status: DayStatus): string {
  return DAY_STATUS[status].label;
}

export function dayStatusShort(status: DayStatus): string {
  return DAY_STATUS[status].short;
}

/** Day status badge. Shows the short code plus an icon; the label is announced by text. */
export function DayStatusBadge({
  status,
  showLabel = false,
  className,
}: {
  status: DayStatus;
  showLabel?: boolean;
  className?: string;
}) {
  const meta = DAY_STATUS[status];
  return (
    <span
      className={cn(
        'border-border/60 inline-flex items-center gap-1 rounded-[4px] border px-1.5 py-0.5 text-xs font-semibold',
        meta.className,
        className,
      )}
    >
      <span aria-hidden="true">{meta.short}</span>
      <span className={showLabel ? undefined : 'sr-only'}>{meta.label}</span>
    </span>
  );
}

const COVERAGE: Record<CoverageStatus, { label: string; className: string }> = {
  GAP: { label: 'Gap', className: 'bg-error-bg text-error' },
  AT_MINIMUM: { label: 'At minimum', className: 'bg-warn-bg text-warn' },
  COVERED: { label: 'Covered', className: 'bg-ok-bg text-ok' },
  NOT_REQUIRED: { label: 'Not required', className: 'bg-bg text-muted' },
};

export function CoverageBadge({ status }: { status: CoverageStatus }) {
  const meta = COVERAGE[status];
  return (
    <Badge className={meta.className}>
      {status === 'GAP' ? (
        <WarningIcon className="h-3.5 w-3.5" />
      ) : status === 'COVERED' ? (
        <CheckIcon className="h-3.5 w-3.5" />
      ) : null}
      {meta.label}
    </Badge>
  );
}

const SEVERITY: Record<Severity, { label: string; className: string; icon: ReactNode }> = {
  ERROR: {
    label: 'Error',
    className: 'bg-error-bg text-error',
    icon: <CrossIcon className="h-3.5 w-3.5" />,
  },
  WARNING: {
    label: 'Warning',
    className: 'bg-warn-bg text-warn',
    icon: <WarningIcon className="h-3.5 w-3.5" />,
  },
  INFO: {
    label: 'Info',
    className: 'bg-info-bg text-info',
    icon: <InfoIcon className="h-3.5 w-3.5" />,
  },
};

export function SeverityBadge({ severity }: { severity: Severity }) {
  const meta = SEVERITY[severity];
  return (
    <Badge className={meta.className}>
      {meta.icon}
      {meta.label}
    </Badge>
  );
}

const VERDICT: Record<ImpactVerdict, { label: string; className: string; icon: ReactNode }> = {
  MAINTAINED: {
    label: 'Coverage kept',
    className: 'bg-ok-bg text-ok',
    icon: <CheckIcon className="h-3.5 w-3.5" />,
  },
  DEGRADED: {
    label: 'At minimum',
    className: 'bg-warn-bg text-warn',
    icon: <WarningIcon className="h-3.5 w-3.5" />,
  },
  BREACHED: {
    label: 'Gap',
    className: 'bg-error-bg text-error',
    icon: <CrossIcon className="h-3.5 w-3.5" />,
  },
};

export function VerdictBadge({ verdict }: { verdict: ImpactVerdict }) {
  const meta = VERDICT[verdict];
  return (
    <Badge className={meta.className}>
      {meta.icon}
      {meta.label}
    </Badge>
  );
}

export function OriginMark({ origin }: { origin: 'INPUT_LOCKED' | 'GENERATED' | 'MANUAL' }) {
  if (origin === 'GENERATED') return null;
  if (origin === 'MANUAL') {
    return (
      <span title="Set by you" className="text-muted inline-flex">
        <PencilIcon className="h-3.5 w-3.5" />
        <span className="sr-only">Set by you</span>
      </span>
    );
  }
  return (
    <span title="Locked from approved input or the calendar" className="text-muted inline-flex">
      <LockIcon className="h-3.5 w-3.5" />
      <span className="sr-only">Locked</span>
    </span>
  );
}

import type { ReactNode } from 'react';
import { cn } from '@/utils/cn';
import { CheckIcon, CrossIcon, InfoIcon, SpinnerIcon, WarningIcon } from '@/components/icons';
import { IconButton } from '@/components/ui/button';

export type FeedbackTone = 'info' | 'success' | 'warning' | 'error';

const TONES: Record<FeedbackTone, { className: string; icon: ReactNode }> = {
  info: { className: 'border-info/30 bg-info-bg text-info', icon: <InfoIcon /> },
  success: { className: 'border-ok/30 bg-ok-bg text-ok', icon: <CheckIcon /> },
  warning: { className: 'border-warn/30 bg-warn-bg text-warn', icon: <WarningIcon /> },
  error: { className: 'border-error/30 bg-error-bg text-error', icon: <CrossIcon /> },
};

export function Alert({
  tone = 'info',
  title,
  children,
  className,
}: {
  tone?: FeedbackTone;
  title?: string;
  children?: ReactNode;
  className?: string;
}) {
  const meta = TONES[tone];
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={cn('rounded-card flex gap-2.5 border p-3 text-sm', meta.className, className)}
    >
      <span className="mt-0.5 shrink-0">{meta.icon}</span>
      <div>
        {title ? <p className="font-semibold">{title}</p> : null}
        {children ? <div className={title ? 'mt-1' : undefined}>{children}</div> : null}
      </div>
    </div>
  );
}

/** Permanent demo banner. It has no dismiss control (DESIGN.md section 2). */
export function Banner({ children }: { children: ReactNode }) {
  return (
    <div className="border-info/30 bg-info-bg text-info border-b px-4 py-2 text-center text-xs">
      {children}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="rounded-card border-border bg-surface border border-dashed px-6 py-10 text-center">
      <p className="text-text text-sm font-semibold">{title}</p>
      {description ? <p className="text-muted mt-1 text-sm">{description}</p> : null}
      {action ? <div className="mt-4 flex justify-center">{action}</div> : null}
    </div>
  );
}

export function Skeleton({ className, lines = 1 }: { className?: string; lines?: number }) {
  return (
    <div className={cn('space-y-2', className)} aria-hidden="true">
      {Array.from({ length: lines }, (_, index) => (
        <div key={index} className="bg-border/60 h-4 animate-pulse rounded-[4px]" />
      ))}
    </div>
  );
}

export function Spinner({ label = 'Loading' }: { label?: string }) {
  return (
    <span role="status" className="text-muted inline-flex items-center gap-2 text-sm">
      <SpinnerIcon />
      {label}
    </span>
  );
}

export interface ToastProps {
  tone?: FeedbackTone;
  message: string;
  action?: ReactNode;
  onDismiss?: () => void;
}

export function Toast({ tone = 'success', message, action, onDismiss }: ToastProps) {
  return (
    <div
      role="status"
      className={cn(
        'rounded-card bg-surface flex items-center gap-3 border py-2 pr-2 pl-3 text-sm shadow-lg',
        TONES[tone].className,
      )}
    >
      <span className="shrink-0">{TONES[tone].icon}</span>
      <p className="flex-1">{message}</p>
      {action}
      {onDismiss ? (
        <IconButton label="Dismiss" onClick={onDismiss}>
          <CrossIcon />
        </IconButton>
      ) : null}
    </div>
  );
}

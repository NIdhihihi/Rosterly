import type { ReactNode } from 'react';
import { cn } from '@/utils/cn';

export function Card({
  children,
  className,
  as: Element = 'section',
}: {
  children: ReactNode;
  className?: string;
  as?: 'section' | 'div' | 'article' | 'li';
}) {
  return (
    <Element className={cn('rounded-card border-border bg-surface border p-4', className)}>
      {children}
    </Element>
  );
}

export function CardTitle({ children, className }: { children: ReactNode; className?: string }) {
  return <h2 className={cn('text-text text-base font-semibold', className)}>{children}</h2>;
}

export type StatTone = 'neutral' | 'error' | 'warn' | 'info' | 'ok';

const TONES: Record<StatTone, string> = {
  neutral: 'border-border bg-surface text-text',
  error: 'border-error/30 bg-error-bg text-error',
  warn: 'border-warn/30 bg-warn-bg text-warn',
  info: 'border-info/30 bg-info-bg text-info',
  ok: 'border-ok/30 bg-ok-bg text-ok',
};

export function StatCard({
  label,
  value,
  hint,
  tone = 'neutral',
  className,
}: {
  label: string;
  value: ReactNode;
  hint?: string;
  tone?: StatTone;
  className?: string;
}) {
  return (
    <div className={cn('rounded-card border p-4', TONES[tone], className)}>
      <p className="text-xs font-semibold tracking-wide uppercase">{label}</p>
      <p className="mt-1 text-2xl font-semibold">{value}</p>
      {hint ? <p className="mt-0.5 text-xs">{hint}</p> : null}
    </div>
  );
}

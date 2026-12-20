import type { ReactNode } from 'react';
import { cn } from '@/utils/cn';
import { ChevronRightIcon } from '@/components/icons';
import { Button } from '@/components/ui/button';

export function Table({
  children,
  className,
  caption,
}: {
  children: ReactNode;
  className?: string;
  caption?: string;
}) {
  return (
    <div className={cn('rounded-card border-border w-full overflow-x-auto border', className)}>
      <table className="w-full border-collapse text-left text-sm">
        {caption ? <caption className="sr-only">{caption}</caption> : null}
        {children}
      </table>
    </div>
  );
}

export function TableHead({ children }: { children: ReactNode }) {
  return (
    <thead className="bg-surface text-muted sticky top-0 z-10 text-xs font-semibold tracking-wide uppercase">
      {children}
    </thead>
  );
}

export function TableBody({ children }: { children: ReactNode }) {
  return <tbody className="divide-border divide-y">{children}</tbody>;
}

export function TableRow({ children, className }: { children: ReactNode; className?: string }) {
  return <tr className={cn('align-top', className)}>{children}</tr>;
}

export function TableCell({
  children,
  className,
  as: Element = 'td',
}: {
  children: ReactNode;
  className?: string;
  as?: 'td' | 'th';
}) {
  return <Element className={cn('px-3 py-2.5', className)}>{children}</Element>;
}

export type SortDirection = 'asc' | 'desc';

export function SortableHeader({
  label,
  direction,
  onSort,
  className,
}: {
  label: string;
  direction: SortDirection | null;
  onSort: () => void;
  className?: string;
}) {
  const ariaSort = direction === 'asc' ? 'ascending' : direction === 'desc' ? 'descending' : 'none';
  return (
    <th scope="col" aria-sort={ariaSort} className={cn('px-3 py-2.5', className)}>
      <button
        type="button"
        onClick={onSort}
        className="hover:text-text inline-flex items-center gap-1 rounded-[4px] text-xs font-semibold tracking-wide uppercase"
      >
        {label}
        <span aria-hidden="true">{direction === 'desc' ? '▾' : '▴'}</span>
      </button>
    </th>
  );
}

export function Pagination({
  pageLabel,
  hasNext,
  hasPrev,
  onNext,
  onPrev,
  className,
}: {
  pageLabel: string;
  hasNext: boolean;
  hasPrev: boolean;
  onNext: () => void;
  onPrev: () => void;
  className?: string;
}) {
  return (
    <nav
      aria-label="Pagination"
      className={cn('flex items-center justify-between gap-3', className)}
    >
      <p className="text-muted text-xs">{pageLabel}</p>
      <div className="flex gap-2">
        <Button variant="secondary" size="sm" onClick={onPrev} disabled={!hasPrev}>
          Previous
        </Button>
        <Button variant="secondary" size="sm" onClick={onNext} disabled={!hasNext}>
          Next
          <ChevronRightIcon className="h-3.5 w-3.5" />
        </Button>
      </div>
    </nav>
  );
}

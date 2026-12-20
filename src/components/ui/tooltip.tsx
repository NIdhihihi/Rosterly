'use client';

import { useId } from 'react';
import type { ReactNode } from 'react';
import { cn } from '@/utils/cn';

/**
 * CSS tooltip. It shows on hover and on keyboard focus (DESIGN.md section 7),
 * so it needs no open state.
 */
export function Tooltip({
  content,
  children,
  className,
}: {
  content: string;
  children: ReactNode;
  className?: string;
}) {
  const id = useId();

  return (
    <span className={cn('group relative inline-flex', className)}>
      <span tabIndex={0} aria-describedby={id} className="rounded-[4px]">
        {children}
      </span>
      <span
        id={id}
        role="tooltip"
        className="rounded-control border-border bg-text text-surface pointer-events-none absolute bottom-full left-1/2 z-20 mb-1.5 w-max max-w-64 -translate-x-1/2 border px-2 py-1 text-xs opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100"
      >
        {content}
      </span>
    </span>
  );
}

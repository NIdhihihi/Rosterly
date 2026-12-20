'use client';

import { useRef } from 'react';
import type { KeyboardEvent, ReactNode } from 'react';
import { cn } from '@/utils/cn';
import { ChevronRightIcon } from '@/components/icons';

function moveFocus(event: KeyboardEvent<HTMLElement>, selector: string) {
  if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
  const items = Array.from(event.currentTarget.querySelectorAll<HTMLElement>(selector));
  if (items.length === 0) return;
  const current = items.indexOf(document.activeElement as HTMLElement);
  const step = event.key === 'ArrowRight' ? 1 : -1;
  const next = items[(current + step + items.length) % items.length];
  event.preventDefault();
  next?.focus();
}

export interface TabItem {
  id: string;
  label: string;
}

export function Tabs({
  items,
  activeId,
  onChange,
  label,
  className,
}: {
  items: TabItem[];
  activeId: string;
  onChange: (id: string) => void;
  label: string;
  className?: string;
}) {
  const listRef = useRef<HTMLDivElement>(null);

  return (
    <div
      ref={listRef}
      role="tablist"
      aria-label={label}
      onKeyDown={(event) => moveFocus(event, '[role="tab"]')}
      className={cn('border-border flex gap-1 overflow-x-auto border-b', className)}
    >
      {items.map((item) => {
        const selected = item.id === activeId;
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={selected}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(item.id)}
            className={cn(
              '-mb-px border-b-2 px-3 py-2.5 text-sm font-medium whitespace-nowrap transition-colors',
              selected
                ? 'border-primary text-primary'
                : 'text-muted hover:text-text border-transparent',
            )}
          >
            {item.label}
          </button>
        );
      })}
    </div>
  );
}

export function SegmentedControl({
  options,
  value,
  onChange,
  label,
  className,
}: {
  options: TabItem[];
  value: string;
  onChange: (id: string) => void;
  label: string;
  className?: string;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      onKeyDown={(event) => moveFocus(event, '[data-segment]')}
      className={cn('rounded-control border-border bg-surface inline-flex border p-0.5', className)}
    >
      {options.map((option) => {
        const selected = option.id === value;
        return (
          <button
            key={option.id}
            data-segment
            type="button"
            aria-pressed={selected}
            onClick={() => onChange(option.id)}
            className={cn(
              'h-9 rounded-[4px] px-3 text-[13px] font-medium transition-colors',
              selected ? 'bg-primary text-white' : 'text-muted hover:text-text',
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

export function FilterChip({
  label,
  count,
  selected = false,
  onClick,
}: {
  label: string;
  count?: number;
  selected?: boolean;
  onClick?: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={cn(
        'inline-flex h-9 items-center gap-1.5 rounded-full border px-3 text-[13px] font-medium transition-colors',
        selected
          ? 'border-primary bg-primary text-white'
          : 'border-border bg-surface text-text hover:bg-bg',
      )}
    >
      {label}
      {typeof count === 'number' ? <span className="tabular-nums">{count}</span> : null}
    </button>
  );
}

export function Breadcrumb({ items }: { items: { label: string; href?: string }[] }) {
  return (
    <nav aria-label="Breadcrumb">
      <ol className="text-muted flex flex-wrap items-center gap-1 text-xs">
        {items.map((item, index) => (
          <li key={`${item.label}-${index}`} className="flex items-center gap-1">
            {index > 0 ? <ChevronRightIcon className="h-3 w-3" /> : null}
            {item.href ? (
              <a href={item.href} className="hover:text-text hover:underline">
                {item.label}
              </a>
            ) : (
              <span aria-current="page" className="text-text">
                {item.label}
              </span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}

export function HelpText({ children }: { children: ReactNode }) {
  return <p className="text-muted text-xs">{children}</p>;
}

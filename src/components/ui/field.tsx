'use client';

import { useEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import { cn } from '@/utils/cn';

/** Props a control receives from `FormField`: id plus description and error wiring. */
export interface ControlProps {
  id: string;
  'aria-describedby'?: string;
  'aria-invalid'?: boolean;
}

export function hintId(id: string): string {
  return `${id}-hint`;
}

export function errorId(id: string): string {
  return `${id}-error`;
}

export interface FormFieldProps {
  id: string;
  label: string;
  hint?: string;
  error?: string;
  required?: boolean;
  className?: string;
  children: (props: ControlProps) => ReactNode;
}

/**
 * Label, hint and error wrapper. The child control gets `id`, description ids
 * and `aria-invalid` so screen readers announce the error (DESIGN.md section 9).
 */
export function FormField({
  id,
  label,
  hint,
  error,
  required = false,
  className,
  children,
}: FormFieldProps) {
  const describedBy = cn(hint ? hintId(id) : undefined, error ? errorId(id) : undefined);

  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <label htmlFor={id} className="text-text text-[13px] font-medium">
        {label}
        {required ? (
          <span className="text-error ml-1" aria-hidden="true">
            *
          </span>
        ) : null}
        {required ? <span className="sr-only"> (required)</span> : null}
      </label>
      {children({
        id,
        'aria-describedby': describedBy === '' ? undefined : describedBy,
        'aria-invalid': error ? true : undefined,
      })}
      {hint ? (
        <p id={hintId(id)} className="text-muted text-xs">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={errorId(id)} className="text-error text-xs font-medium" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export interface ErrorSummaryItem {
  /** Field id the link jumps to. */
  id: string;
  message: string;
}

export interface ErrorSummaryProps {
  title?: string;
  items: ErrorSummaryItem[];
}

/** Error summary at the top of a form. Focus moves here on a failed submit. */
export function ErrorSummary({ title = 'Check the highlighted fields', items }: ErrorSummaryProps) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (items.length > 0) ref.current?.focus();
  }, [items]);

  if (items.length === 0) return null;

  return (
    <div
      ref={ref}
      tabIndex={-1}
      role="alert"
      className="rounded-card border-error/40 bg-error-bg text-error border p-4 text-sm"
    >
      <p className="font-semibold">{title}</p>
      <ul className="mt-2 list-disc pl-5">
        {items.map((item) => (
          <li key={item.id}>
            <a href={`#${item.id}`} className="underline underline-offset-2">
              {item.message}
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}

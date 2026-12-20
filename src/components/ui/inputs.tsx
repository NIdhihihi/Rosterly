import type { InputHTMLAttributes, SelectHTMLAttributes, TextareaHTMLAttributes } from 'react';
import { cn } from '@/utils/cn';
import { SearchIcon } from '@/components/icons';
import type { ControlProps } from '@/components/ui/field';

type NativeInput = Omit<InputHTMLAttributes<HTMLInputElement>, keyof ControlProps>;

export const controlClass =
  'h-11 w-full rounded-control border border-border bg-surface px-3 text-sm text-text placeholder:text-muted transition-colors aria-invalid:border-error disabled:cursor-not-allowed disabled:bg-bg disabled:text-muted';

export type TextInputProps = ControlProps & NativeInput;

export function TextInput({ className, ...props }: TextInputProps) {
  return <input type="text" className={cn(controlClass, className)} {...props} />;
}

export function DateInput({ className, ...props }: TextInputProps) {
  return <input type="date" className={cn(controlClass, className)} {...props} />;
}

export function MonthInput({ className, ...props }: TextInputProps) {
  return <input type="month" className={cn(controlClass, className)} {...props} />;
}

export function NumberInput({ className, ...props }: TextInputProps) {
  return <input type="number" className={cn(controlClass, className)} {...props} />;
}

export function TimeInput({ className, ...props }: TextInputProps) {
  return <input type="time" className={cn(controlClass, className)} {...props} />;
}

export function SearchInput({ className, ...props }: TextInputProps) {
  return (
    <div className={cn('relative', className)}>
      <SearchIcon className="text-muted pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2" />
      <input type="search" className={cn(controlClass, 'pl-9')} placeholder="Search" {...props} />
    </div>
  );
}

export type SelectProps = ControlProps &
  Omit<SelectHTMLAttributes<HTMLSelectElement>, keyof ControlProps> & {
    options: { value: string; label: string; disabled?: boolean }[];
    placeholder?: string;
  };

export function Select({ options, placeholder, className, ...props }: SelectProps) {
  return (
    <select className={cn(controlClass, 'pr-8', className)} {...props}>
      {placeholder ? (
        <option value="" disabled>
          {placeholder}
        </option>
      ) : null}
      {options.map((option) => (
        <option key={option.value} value={option.value} disabled={option.disabled}>
          {option.label}
        </option>
      ))}
    </select>
  );
}

export type TextAreaProps = ControlProps &
  Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, keyof ControlProps>;

export function TextArea({ className, rows = 3, ...props }: TextAreaProps) {
  return <textarea rows={rows} className={cn(controlClass, 'h-auto py-2', className)} {...props} />;
}

export type CheckboxProps = ControlProps &
  Omit<InputHTMLAttributes<HTMLInputElement>, keyof ControlProps | 'type'> & {
    label: string;
    hint?: string;
  };

export function Checkbox({ label, hint, className, ...props }: CheckboxProps) {
  return (
    <label className={cn('text-text flex items-start gap-2.5 text-sm', className)}>
      <input
        type="checkbox"
        className="border-border text-primary accent-primary mt-0.5 h-4 w-4 shrink-0 rounded-[4px] border"
        {...props}
      />
      <span>
        <span>{label}</span>
        {hint ? <span className="text-muted block text-xs">{hint}</span> : null}
      </span>
    </label>
  );
}

export type ToggleProps = ControlProps &
  Omit<InputHTMLAttributes<HTMLInputElement>, keyof ControlProps | 'type'> & {
    label: string;
    hint?: string;
  };

/** Switch control. The input keeps a real checkbox role and label. */
export function Toggle({ label, hint, className, ...props }: ToggleProps) {
  return (
    <label className={cn('text-text flex items-center gap-3 text-sm', className)}>
      <input type="checkbox" role="switch" className="peer sr-only" {...props} />
      <span
        aria-hidden="true"
        className="bg-border peer-checked:bg-primary peer-focus-visible:ring-primary relative h-6 w-11 shrink-0 rounded-full transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-offset-2 peer-disabled:opacity-50 peer-checked:[&>span]:translate-x-5"
      >
        <span className="bg-surface absolute top-0.5 left-0.5 h-5 w-5 rounded-full shadow-sm transition-transform" />
      </span>
      <span>
        <span>{label}</span>
        {hint ? <span className="text-muted block text-xs">{hint}</span> : null}
      </span>
    </label>
  );
}

export interface WeekdaySelectProps extends ControlProps {
  /** ISO weekday numbers 1 (Monday) to 7 (Sunday). */
  value: number[];
  onChange: (next: number[]) => void;
  labels: Record<number, string>;
  disabled?: boolean;
}

/** Multi-select for weekday numbers. Labels come from the caller, never hardcoded here. */
export function WeekdaySelect({
  id,
  value,
  onChange,
  labels,
  disabled,
  'aria-describedby': describedBy,
}: WeekdaySelectProps) {
  const toggle = (weekday: number) => {
    const next = value.includes(weekday)
      ? value.filter((day) => day !== weekday)
      : [...value, weekday].sort((a, b) => a - b);
    onChange(next);
  };

  return (
    <div id={id} role="group" aria-describedby={describedBy} className="flex flex-wrap gap-2">
      {[1, 2, 3, 4, 5, 6, 7].map((weekday) => {
        const selected = value.includes(weekday);
        return (
          <button
            key={weekday}
            type="button"
            aria-pressed={selected}
            disabled={disabled}
            onClick={() => toggle(weekday)}
            className={cn(
              'rounded-control h-11 min-w-11 border px-2 text-[13px] font-medium transition-colors',
              selected
                ? 'border-primary bg-primary text-white'
                : 'border-border bg-surface text-text hover:bg-bg',
              disabled && 'cursor-not-allowed opacity-60',
            )}
          >
            {labels[weekday] ?? String(weekday)}
          </button>
        );
      })}
    </div>
  );
}

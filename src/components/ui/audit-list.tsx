import { cn } from '@/utils/cn';

export interface AuditItem {
  id: string;
  kind: string;
  summary: string;
  createdAt: string;
}

/** Audit entries, newest first. Times are formatted by the caller. */
export function AuditList({
  items,
  emptyText = 'No history yet.',
  className,
}: {
  items: AuditItem[];
  emptyText?: string;
  className?: string;
}) {
  if (items.length === 0) {
    return <p className={cn('text-muted text-sm', className)}>{emptyText}</p>;
  }

  return (
    <ol className={cn('divide-border divide-y', className)}>
      {items.map((item) => (
        <li key={item.id} className="flex flex-col gap-0.5 py-2.5">
          <span className="text-muted text-xs">{item.createdAt}</span>
          <span className="text-text text-sm">
            <span className="font-medium">{item.kind}</span> · {item.summary}
          </span>
        </li>
      ))}
    </ol>
  );
}

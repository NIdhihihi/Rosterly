import type { Conflict, ImpactVerdict, SuggestionDelta, SuggestionType } from '@/domain/types';
import { cn } from '@/utils/cn';
import { SeverityBadge, VerdictBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { CheckIcon, CrossIcon, WarningIcon } from '@/components/icons';

export function CauseList({ causes }: { causes: string[] }) {
  if (causes.length === 0) return null;
  return (
    <div className="mt-2">
      <p className="text-muted text-xs font-semibold tracking-wide uppercase">Causes</p>
      <ul className="text-text mt-1 list-disc pl-5 text-sm">
        {causes.map((cause, index) => (
          <li key={`${cause}-${index}`}>{cause}</li>
        ))}
      </ul>
    </div>
  );
}

function countLabel(count: number, unit: 'error' | 'warning'): string {
  return `${count} ${unit}${count === 1 ? '' : 's'}`;
}

export function DeltaSummary({ delta }: { delta: SuggestionDelta }) {
  return (
    <p className="text-muted text-xs">
      Removes {countLabel(delta.removed.errors, 'error')}, adds{' '}
      {countLabel(delta.added.errors, 'error')}. {delta.unchanged} unchanged.
    </p>
  );
}

export interface SuggestionCardProps {
  index: number;
  type: SuggestionType;
  text: string;
  delta?: SuggestionDelta;
  onApply?: () => void;
  applying?: boolean;
  applyDisabledReason?: string;
}

/** Suggestion block with its own Apply action (DESIGN.md section 4.8). */
export function SuggestionCard({
  index,
  type,
  text,
  delta,
  onApply,
  applying = false,
  applyDisabledReason,
}: SuggestionCardProps) {
  return (
    <div
      role="group"
      aria-label={`Suggestion ${index}: ${type}`}
      className="rounded-card border-border bg-bg border p-3"
    >
      <p className="text-muted text-[11px] font-semibold tracking-wide uppercase">
        <span>Suggestion {index}</span> · <span>{type}</span>
      </p>
      <p className="text-text mt-1 text-sm">{text}</p>
      {delta ? <div className="mt-1">{<DeltaSummary delta={delta} />}</div> : null}
      <div className="mt-2 flex items-center gap-2">
        {onApply ? (
          <Button
            size="sm"
            onClick={onApply}
            loading={applying}
            disabled={Boolean(applyDisabledReason)}
          >
            Apply
          </Button>
        ) : null}
        {applyDisabledReason ? <p className="text-muted text-xs">{applyDisabledReason}</p> : null}
      </div>
    </div>
  );
}

export interface ConflictCardProps {
  conflict: Conflict;
  /** Prepared scope text, for example "Brand A · Process A · 10 Dec 2026". */
  scopeText: string;
  causes: string[];
  /** Prepared suggestion text, one entry per suggestion. */
  suggestionTexts: string[];
  onApply?: (index: number) => void;
  applyingIndex?: number | null;
  onRemoveCover?: () => void;
}

export function ConflictCard({
  conflict,
  scopeText,
  causes,
  suggestionTexts,
  onApply,
  applyingIndex = null,
  onRemoveCover,
}: ConflictCardProps) {
  return (
    <article
      aria-labelledby={`conflict-${conflict.id}`}
      className="rounded-card border-border bg-surface border p-4"
    >
      <div className="flex flex-wrap items-center gap-2">
        <SeverityBadge severity={conflict.severity} />
        <span className="text-muted text-xs font-medium tracking-wide">{conflict.code}</span>
        <span className="text-muted text-xs">{scopeText}</span>
      </div>
      <h3 id={`conflict-${conflict.id}`} className="text-text mt-2 text-sm font-medium">
        {conflict.explanation}
      </h3>
      <CauseList causes={causes} />
      {suggestionTexts.length > 0 ? (
        <div className="mt-3 space-y-2">
          {conflict.suggestions.map((suggestion, index) => (
            <SuggestionCard
              key={`${suggestion.type}-${index}`}
              index={index + 1}
              type={suggestion.type}
              text={suggestionTexts[index] ?? ''}
              delta={suggestion.delta}
              onApply={onApply ? () => onApply(index) : undefined}
              applying={applyingIndex === index}
            />
          ))}
        </div>
      ) : null}
      {conflict.code === 'COVER_NOT_REQUIRED' && onRemoveCover ? (
        <div className="mt-3">
          <Button variant="secondary" size="sm" onClick={onRemoveCover}>
            Remove cover
          </Button>
        </div>
      ) : null}
    </article>
  );
}

const VERDICT_ICON: Record<ImpactVerdict, typeof CheckIcon> = {
  MAINTAINED: CheckIcon,
  DEGRADED: WarningIcon,
  BREACHED: CrossIcon,
};

const VERDICT_TONE: Record<ImpactVerdict, string> = {
  MAINTAINED: 'border-ok/30 bg-ok-bg text-ok',
  DEGRADED: 'border-warn/30 bg-warn-bg text-warn',
  BREACHED: 'border-error/30 bg-error-bg text-error',
};

export function VerdictCard({
  brandName,
  verdict,
  summary,
  reasons,
  className,
}: {
  brandName: string;
  verdict: ImpactVerdict;
  summary: string;
  reasons: string[];
  className?: string;
}) {
  const Icon = VERDICT_ICON[verdict];
  return (
    <div className={cn('rounded-card border p-3', VERDICT_TONE[verdict], className)}>
      <div className="flex flex-wrap items-center gap-2">
        <Icon className="h-4 w-4" aria-hidden="true" />
        <p className="text-sm font-semibold">{brandName}</p>
        <VerdictBadge verdict={verdict} />
        <span className="text-[11px] font-semibold tracking-wide">{verdict}</span>
      </div>
      <p className="mt-1 text-sm">{summary}</p>
      {reasons.length > 0 ? (
        <ul className="mt-1 list-disc pl-5 text-xs">
          {reasons.map((reason) => (
            <li key={reason}>{reason}</li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

import { renderMessage } from './messages';
import type { Conflict } from './types';

/** Render a conflict explanation from the message catalogue. */
export function describeConflict(
  conflict: Pick<Conflict, 'explanationKey' | 'explanationParams'>,
): string {
  return renderMessage(conflict.explanationKey, conflict.explanationParams);
}

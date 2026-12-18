import type { ConflictCode, SuggestionType } from './types';

export interface MessageTemplate {
  key: string;
  template: string;
}

export const CONFLICT_MESSAGES: Record<ConflictCode, MessageTemplate> = {
  NO_COVERAGE: {
    key: 'conflict.NO_COVERAGE',
    template: 'No one is available for {processName} on {date}. Required staff: {required}.',
  },
  BELOW_MINIMUM: {
    key: 'conflict.BELOW_MINIMUM',
    template: '{processName} has {available} of {required} required staff on {date}.',
  },
  UNSTAFFED_PROCESS: {
    key: 'conflict.UNSTAFFED_PROCESS',
    template: '{processName} has no active regular assignment.',
  },
  INFEASIBLE_REQUIREMENT: {
    key: 'conflict.INFEASIBLE_REQUIREMENT',
    template:
      '{processName} requires {required} staff on {date}, but only {assigned} regular employees are assigned. Backup cover or a new assignment may resolve this.',
  },
  OVERLAPPING_ASSIGNMENT: {
    key: 'conflict.OVERLAPPING_ASSIGNMENT',
    template: '{employeeName} has overlapping obligations above 100% on {date}.',
  },
  WEEKLY_OFF_QUOTA_VIOLATION: {
    key: 'conflict.WEEKLY_OFF_QUOTA_VIOLATION',
    template:
      '{employeeName} has {actual} rest days in the week of {weekStart}, but needs {required}.',
  },
  CROSS_BRAND_GAP: {
    key: 'conflict.CROSS_BRAND_GAP',
    template:
      '{employeeName} is not working on {date}, which causes shortfalls in {brandCount} brands: {brands}.',
  },
  COVER_NOT_REQUIRED: {
    key: 'conflict.COVER_NOT_REQUIRED',
    template: 'The cover for {employeeName} on {processName} on {date} is not required.',
  },
  PREFERENCE_VIOLATED: {
    key: 'conflict.PREFERENCE_VIOLATED',
    template: '{employeeName} is off on {date}, which is not a preferred weekday.',
  },
  SINGLE_POINT_OF_FAILURE: {
    key: 'conflict.SINGLE_POINT_OF_FAILURE',
    template: '{brandName} depends on a single regular employee.',
  },
};

export const SUGGESTION_MESSAGES: Record<SuggestionType, MessageTemplate> = {
  BACKUP_COVER: {
    key: 'suggestion.BACKUP_COVER',
    template: 'Cover by {employeeName} for {processName} on {date} at {allocationPercent}%.',
  },
  SHIFT_WEEKLY_OFF: {
    key: 'suggestion.SHIFT_WEEKLY_OFF',
    template: 'Move {employeeName} weekly off from {fromDate} to {toDate}.',
  },
  ADD_ASSIGNMENT: {
    key: 'suggestion.ADD_ASSIGNMENT',
    template: 'Add {employeeName} as a regular assignee for {processName} at {allocationPercent}%.',
  },
  MANUAL_ESCALATION: {
    key: 'suggestion.MANUAL_ESCALATION',
    template: 'No automatic fix. Manager must decide how to resolve {code}: {explanation}',
  },
};

const MESSAGE_CATALOGUE = new Map<string, MessageTemplate>();
for (const entry of Object.values(CONFLICT_MESSAGES)) MESSAGE_CATALOGUE.set(entry.key, entry);
for (const entry of Object.values(SUGGESTION_MESSAGES)) MESSAGE_CATALOGUE.set(entry.key, entry);

export function getMessageTemplate(key: string): MessageTemplate {
  return MESSAGE_CATALOGUE.get(key) ?? { key, template: '{msg}' };
}

export function renderMessage(key: string, params: Record<string, string | number>): string {
  const template = getMessageTemplate(key).template;
  return template.replace(/\{([A-Za-z0-9_]+)\}/g, (match, name: string) => {
    const value = params[name];
    return value === undefined ? match : String(value);
  });
}

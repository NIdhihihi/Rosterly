// @vitest-environment jsdom
import '../../setup/dom';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { Conflict, Suggestion } from '@/domain/types';
import { CoverageLegend, Legend, MiniCoverageCell, RosterCell } from '@/components/roster/cell';
import { ConflictCard, DeltaSummary, VerdictCard } from '@/components/roster/conflict';

const coverSuggestion: Suggestion = {
  type: 'BACKUP_COVER',
  summaryKey: 'suggestion.backupCover',
  summaryParams: { count: 1 },
  request: { method: 'POST', path: '/api/v1/rosters/2026-12/covers' },
  delta: { added: { errors: 0, warnings: 0 }, removed: { errors: 1, warnings: 0 }, unchanged: 2 },
};

const conflict: Conflict = {
  id: 'conflict-1',
  code: 'BELOW_MINIMUM',
  severity: 'ERROR',
  isRollup: false,
  scope: { date: '2026-12-10', processId: 'process-a', brandId: 'brand-a' },
  requirementRef: 'req-1',
  causes: [{ type: 'LEAVE', employeeId: 'employee-a' }],
  explanationKey: 'conflict.belowMinimum',
  explanationParams: { required: 2, available: 1 },
  explanation: 'Need 2 people, 1 is available.',
  suggestions: [coverSuggestion],
};

describe('TASK-050 roster cell', () => {
  it('TASK-050 names the employee, date, status and origin', () => {
    render(
      <RosterCell
        employeeName="Employee A"
        dateLabel="10 Dec 2026"
        status="WEEKLY_OFF"
        origin="MANUAL"
      />,
    );

    expect(
      screen.getByRole('button', { name: 'Employee A, 10 Dec 2026, Weekly off, set by you' }),
    ).toBeInTheDocument();
  });

  it('TASK-050 marks a locked day and a cover', () => {
    render(
      <RosterCell
        employeeName="Employee B"
        dateLabel="11 Dec 2026"
        status="LEAVE"
        origin="INPUT_LOCKED"
        hasCover
      />,
    );

    expect(
      screen.getByRole('button', {
        name: 'Employee B, 11 Dec 2026, Leave, locked, has a cover',
      }),
    ).toBeInTheDocument();
  });

  it('TASK-050 opens the inspector on click', async () => {
    const user = userEvent.setup();
    const onOpen = vi.fn();
    render(
      <RosterCell
        employeeName="Employee C"
        dateLabel="12 Dec 2026"
        status="WORKING"
        origin="GENERATED"
        onOpen={onOpen}
      />,
    );

    await user.click(screen.getByRole('button', { name: /Employee C/ }));
    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  it('TASK-050 shows have/need for a coverage cell', () => {
    render(<MiniCoverageCell have={1} need={2} status="GAP" />);
    expect(screen.getByText('1/2')).toBeInTheDocument();
    expect(screen.getByText('1 available of 2 needed, gap')).toBeInTheDocument();
  });

  it('TASK-050 legend names every day status', () => {
    render(
      <div>
        <Legend />
        <CoverageLegend />
      </div>,
    );

    expect(screen.getAllByText('Weekly off').length).toBeGreaterThan(0);
    expect(screen.getByText('At minimum')).toBeInTheDocument();
  });
});

describe('TASK-050 conflict card', () => {
  it('TASK-050 shows severity, code, explanation and causes', () => {
    render(
      <ConflictCard
        conflict={conflict}
        scopeText="Brand A · Process A · 10 Dec 2026"
        causes={['Employee A — Leave']}
        suggestionTexts={['Cover by Employee B']}
      />,
    );

    expect(screen.getByText('Error')).toBeInTheDocument();
    expect(screen.getByText('BELOW_MINIMUM')).toBeInTheDocument();
    expect(screen.getByText('Need 2 people, 1 is available.')).toBeInTheDocument();
    expect(screen.getByText('Employee A — Leave')).toBeInTheDocument();
    expect(screen.getByText('Cover by Employee B')).toBeInTheDocument();
    expect(screen.getByText(/Removes 1 error, adds 0 errors/)).toBeInTheDocument();
  });

  it('TASK-050 applies a suggestion by index', async () => {
    const user = userEvent.setup();
    const onApply = vi.fn();
    render(
      <ConflictCard
        conflict={conflict}
        scopeText="Brand A"
        causes={[]}
        suggestionTexts={['Cover by Employee B']}
        onApply={onApply}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Apply' }));
    expect(onApply).toHaveBeenCalledWith(0);
  });

  it('TASK-050 summarises a delta in words', () => {
    render(
      <DeltaSummary
        delta={{
          added: { errors: 0, warnings: 1 },
          removed: { errors: 2, warnings: 0 },
          unchanged: 3,
        }}
      />,
    );

    expect(screen.getByText(/Removes 2 errors, adds 0 errors/)).toBeInTheDocument();
  });

  it('TASK-050 shows a verdict with reasons', () => {
    render(
      <VerdictCard
        brandName="Brand A"
        verdict="BREACHED"
        summary="Gap on 1 day"
        reasons={['10 Dec: Process A dropped from covered to gap']}
      />,
    );

    expect(screen.getByText('Gap')).toBeInTheDocument();
    expect(screen.getByText('Gap on 1 day')).toBeInTheDocument();
    expect(screen.getByText('10 Dec: Process A dropped from covered to gap')).toBeInTheDocument();
  });
});

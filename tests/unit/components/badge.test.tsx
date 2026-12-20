// @vitest-environment jsdom
import '../../setup/dom';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import {
  CoverageBadge,
  DayStatusBadge,
  OriginMark,
  SeverityBadge,
  VerdictBadge,
} from '@/components/ui/badge';

describe('TASK-050 status badges', () => {
  it('TASK-050 shows a short code and an accessible day status label', () => {
    render(<DayStatusBadge status="LEAVE" />);
    expect(screen.getByText('LV')).toBeInTheDocument();
    expect(screen.getByText('Leave')).toBeInTheDocument();
  });

  it('TASK-050 shows the visible label when showLabel is set', () => {
    render(<DayStatusBadge status="WEEKLY_OFF" showLabel />);
    expect(screen.getByText('Weekly off')).toBeVisible();
  });

  it('TASK-050 states coverage in words, not colour alone', () => {
    render(<CoverageBadge status="GAP" />);
    expect(screen.getByText('Gap')).toBeInTheDocument();
  });

  it('TASK-050 states severity and verdict in words', () => {
    render(
      <div>
        <SeverityBadge severity="ERROR" />
        <VerdictBadge verdict="DEGRADED" />
      </div>,
    );
    expect(screen.getByText('Error')).toBeInTheDocument();
    expect(screen.getByText('At minimum')).toBeInTheDocument();
  });

  it('TASK-050 marks manual and locked days for screen readers', () => {
    render(
      <div>
        <OriginMark origin="MANUAL" />
        <OriginMark origin="INPUT_LOCKED" />
        <OriginMark origin="GENERATED" />
      </div>,
    );
    expect(screen.getByText('Set by you')).toBeInTheDocument();
    expect(screen.getByText('Locked')).toBeInTheDocument();
    expect(screen.getAllByText(/Set by you|Locked/)).toHaveLength(2);
  });
});

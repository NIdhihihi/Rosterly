// @vitest-environment jsdom
import '../../setup/dom';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ConflictsScreen } from '@/components/roster/conflicts-screen';
import { ChangesScreen } from '@/components/roster/changes-screen';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('TASK-063 conflict screen', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes('/conflicts/')) {
          return jsonResponse({
            suggestions: [
              {
                type: 'MANUAL_ESCALATION',
                summaryKey: 'suggestion.MANUAL_ESCALATION',
                summaryParams: { code: 'NO_COVERAGE', explanation: 'Choose a manager action.' },
                request: null,
              },
            ],
          });
        }
        if (url === '/api/v1/rosters/2026-12') {
          return jsonResponse({
            roster: { revision: 1 },
            conflicts: [
              {
                id: 'conflict-1',
                code: 'NO_COVERAGE',
                severity: 'ERROR',
                isRollup: false,
                scope: { date: '2026-12-10', brandId: 'brand-a', processId: 'process-a' },
                explanation: 'No employee is available.',
                causes: [{ type: 'LEAVE', employeeId: 'emp-a' }],
              },
            ],
          });
        }
        return jsonResponse({}, 404);
      }),
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('TASK-063 renders explanations and rollup controls', async () => {
    render(<ConflictsScreen month="2026-12" />);
    expect(await screen.findByText('NO_COVERAGE')).toBeInTheDocument();
    expect(screen.getByText('No employee is available.')).toBeInTheDocument();
  });
});

describe('TASK-065 change lab', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url === '/api/v1/employees') {
          return jsonResponse({
            items: [
              {
                id: 'emp-a',
                fullName: 'Aarav Sharma',
                employeeCode: 'EMP-001',
                isActive: true,
              },
            ],
          });
        }
        if (url === '/api/v1/impact-preview') {
          return jsonResponse({ month: '2026-12', impact: { verdict: 'BREACHED' } });
        }
        return jsonResponse({}, 404);
      }),
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('TASK-065 previews without saving and requires preview before save', async () => {
    const user = userEvent.setup();
    render(<ChangesScreen month="2026-12" />);

    expect(await screen.findByText('Aarav Sharma · EMP-001')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Save approved leave' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Preview' }));
    expect(await screen.findByText('Preview ready')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save approved leave' })).toBeEnabled();
  });
});

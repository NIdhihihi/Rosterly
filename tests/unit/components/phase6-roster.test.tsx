// @vitest-environment jsdom
import '../../setup/dom';
import { fireEvent, render, screen } from '@testing-library/react';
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

describe('TC-27 conflict screen', () => {
  let applied = false;
  let postAttempts = 0;

  beforeEach(() => {
    applied = false;
    postAttempts = 0;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        if (url.includes('/conflicts/')) {
          return jsonResponse({
            suggestions: [
              {
                type: 'BACKUP_COVER',
                summaryKey: 'suggestion.BACKUP_COVER',
                summaryParams: { employeeName: 'Priya Sen' },
                request: {
                  method: 'POST',
                  path: '/api/v1/rosters/2026-12/covers',
                  body: {
                    processId: 'process-a',
                    employeeId: 'emp-b',
                    date: '2026-12-10',
                    allocationPercent: 50,
                  },
                },
              },
            ],
          });
        }
        if (url === '/api/v1/rosters/2026-12/covers' && init?.method === 'POST') {
          postAttempts += 1;
          if (postAttempts === 1) {
            return jsonResponse(
              { error: { code: 'CONFLICT', message: 'Cover could not be added.' } },
              409,
            );
          }
          applied = true;
          return jsonResponse({ revision: 2 }, 201);
        }
        if (url === '/api/v1/rosters/2026-12') {
          return jsonResponse({
            roster: { revision: applied ? 2 : 1 },
            conflicts: applied
              ? []
              : [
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

  it('TC-27 renders explanations, rollup controls and apply error and success states', async () => {
    const user = userEvent.setup();
    render(<ConflictsScreen month="2026-12" />);
    expect(await screen.findByText('NO_COVERAGE')).toBeInTheDocument();
    expect(screen.getByText('No employee is available.')).toBeInTheDocument();
    expect(await screen.findByText('BACKUP_COVER')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Apply' }));
    expect(await screen.findByText('Cover could not be added.')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Apply' }));
    expect(await screen.findByText('No conflicts')).toBeInTheDocument();
    expect(postAttempts).toBe(2);
  });
});

describe('TC-24 change lab', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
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
        if (url === '/api/v1/impact-preview' && init?.method === 'POST') {
          return jsonResponse({
            month: '2026-12',
            impact: {
              added: [
                {
                  id: 'conflict-1',
                  code: 'NO_COVERAGE',
                  severity: 'ERROR',
                  isRollup: false,
                  scope: { date: '2026-12-16', processId: 'proc-a' },
                  explanation: 'No employee is available.',
                },
              ],
              removed: [],
              unchangedCount: 0,
              perBrandVerdicts: [
                {
                  brandId: 'brand-a',
                  brandName: 'Brand A',
                  verdict: 'BREACHED',
                  reasons: [
                    {
                      processId: 'proc-a',
                      date: '2026-12-16',
                      before: 'AT_MINIMUM',
                      after: 'GAP',
                    },
                  ],
                },
              ],
              crossBrand: [],
            },
          });
        }
        if (url === '/api/v1/leaves' && init?.method === 'POST') {
          return jsonResponse({ item: { id: 'leave-1', status: 'APPROVED' }, impact: [] }, 201);
        }
        return jsonResponse({}, 404);
      }),
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('TC-24 previews without saving, resets on form change and saves only after preview', async () => {
    const user = userEvent.setup();
    const fetchMock = vi.mocked(fetch);
    render(<ChangesScreen month="2026-12" />);

    expect(await screen.findByText('Aarav Sharma · EMP-001')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Save approved leave' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Preview' }));
    expect(await screen.findByText('Preview ready')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save approved leave' })).toBeEnabled();

    const callsAfterPreview = fetchMock.mock.calls.map(([input]) => String(input));
    expect(callsAfterPreview).toContain('/api/v1/impact-preview');
    expect(callsAfterPreview).not.toContain('/api/v1/leaves');

    fireEvent.change(screen.getByLabelText('From'), { target: { value: '2026-12-02' } });
    expect(screen.queryByRole('button', { name: 'Save approved leave' })).not.toBeInTheDocument();
    expect(screen.getByText('Preview a change before saving.')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Preview' }));
    await screen.findByText('Preview ready');
    await user.click(screen.getByRole('button', { name: 'Save approved leave' }));
    expect(await screen.findByText('Leave saved')).toBeInTheDocument();
    expect(screen.getByText('The roster is now DRAFT.')).toBeInTheDocument();
    const saveCall = fetchMock.mock.calls.find(([input]) => String(input) === '/api/v1/leaves');
    expect(saveCall?.[1]).toMatchObject({ method: 'POST' });
  });
});

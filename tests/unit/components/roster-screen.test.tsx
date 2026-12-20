// @vitest-environment jsdom
import '../../setup/dom';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RosterScreen } from '@/components/roster/roster-screen';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('TASK-060 roster screen', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        if (url === '/api/v1/pods') {
          return jsonResponse({
            items: [{ id: 'pod-a', name: 'Pod Alpha', leadEmployeeId: null, isActive: true }],
          });
        }
        if (url === '/api/v1/employees') {
          return jsonResponse({
            items: [
              {
                id: 'emp-a',
                fullName: 'Aarav Sharma',
                employeeCode: 'EMP-001',
                podId: 'pod-a',
                isActive: true,
              },
            ],
          });
        }
        if (url === '/api/v1/assignments') {
          return jsonResponse({ items: [] });
        }
        if (url === '/api/v1/rosters/2026-12' && (!init || init.method === undefined)) {
          return jsonResponse(
            {
              error: { code: 'NOT_FOUND', message: 'Roster not found.' },
            },
            404,
          );
        }
        if (url === '/api/v1/rosters/generate' && init?.method === 'POST') {
          return jsonResponse(
            {
              roster: { month: '2026-12', status: 'DRAFT', revision: 1 },
              entries: [
                {
                  id: 'entry-a',
                  employeeId: 'emp-a',
                  date: '2026-12-01',
                  status: 'WORKING',
                  origin: 'GENERATED',
                },
              ],
              covers: [],
              coverage: { cells: [], brandDays: [] },
              conflicts: [],
              summary: {
                entries: 31,
                covers: 0,
                errors: 5,
                warnings: 1,
                info: 12,
                iterations: 2,
                mode: 'FULL',
              },
            },
            201,
          );
        }
        return jsonResponse({}, 404);
      }),
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('TASK-060 shows a no-roster state and opens the generate dialog', async () => {
    const user = userEvent.setup();
    render(<RosterScreen month="2026-12" />);

    expect(await screen.findByText('No roster for 2026-12 yet')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Generate roster' }));
    expect(await screen.findByRole('dialog', { name: 'Generate roster' })).toBeInTheDocument();
  });

  it('TASK-060 generates with FULL and shows the result summary', async () => {
    const user = userEvent.setup();
    render(<RosterScreen month="2026-12" />);

    await user.click(await screen.findByRole('button', { name: 'Generate roster' }));
    await user.click(await screen.findByRole('button', { name: 'Generate' }));

    expect(await screen.findByText('Generation complete')).toBeInTheDocument();
    expect(screen.getAllByText('5').length).toBeGreaterThan(0);
    expect(screen.getAllByText('31').length).toBeGreaterThan(0);
  });

  it('TASK-060 renders company grid status text without roster editing', async () => {
    vi.mocked(fetch).mockImplementationOnce(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url === '/api/v1/rosters/2026-12') {
        return jsonResponse({
          roster: {
            month: '2026-12',
            status: 'DRAFT',
            revision: 2,
            generatedAt: null,
            publishedAt: null,
          },
          entries: [
            {
              id: 'entry-a',
              employeeId: 'emp-a',
              date: '2026-12-01',
              status: 'WORKING',
              origin: 'GENERATED',
            },
          ],
          covers: [],
          coverage: { cells: [], brandDays: [] },
          conflicts: [],
        });
      }
      if (url === '/api/v1/pods') {
        return jsonResponse({
          items: [{ id: 'pod-a', name: 'Pod Alpha', leadEmployeeId: null, isActive: true }],
        });
      }
      if (url === '/api/v1/employees') {
        return jsonResponse({
          items: [
            {
              id: 'emp-a',
              fullName: 'Aarav Sharma',
              employeeCode: 'EMP-001',
              podId: 'pod-a',
              isActive: true,
            },
          ],
        });
      }
      if (url === '/api/v1/assignments') {
        return jsonResponse({ items: [] });
      }
      return jsonResponse({}, 404);
    });

    render(<RosterScreen month="2026-12" />);

    expect(await screen.findByText('Aarav Sharma')).toBeInTheDocument();
    expect(screen.getByLabelText(/Aarav Sharma, 1 Dec 2026, Working/)).toBeInTheDocument();
  });
});

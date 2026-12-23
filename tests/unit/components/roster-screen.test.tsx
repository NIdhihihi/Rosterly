// @vitest-environment jsdom
import '../../setup/dom';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RosterScreen } from '@/components/roster/roster-screen';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function installDefaultFetch() {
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
              weeklyOffPolicy: 'FLEXIBLE',
              weeklyOffsPerWeek: 1,
              preferredWeeklyOffWeekdays: [],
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
}

interface MockRosterOptions {
  entries?: Array<{
    id: string;
    employeeId: string;
    date: string;
    status: string;
    origin: string;
  }>;
  conflicts?: Array<Record<string, unknown>>;
  coverage?: { cells: Array<Record<string, unknown>>; brandDays: unknown[] };
  assignments?: Array<Record<string, unknown>>;
  brands?: Array<Record<string, unknown>>;
  processes?: Array<Record<string, unknown>>;
  calendars?: Array<Record<string, unknown>>;
  covers?: Array<Record<string, unknown>>;
  revision?: number;
  onRequest?: (url: string, init?: RequestInit) => Response | null;
}

function installRosterFetch(options: MockRosterOptions = {}) {
  const entries = options.entries ?? [
    {
      id: 'entry-1',
      employeeId: 'emp-a',
      date: '2026-12-01',
      status: 'WORKING',
      origin: 'GENERATED',
    },
    {
      id: 'entry-2',
      employeeId: 'emp-a',
      date: '2026-12-02',
      status: 'LEAVE',
      origin: 'INPUT_LOCKED',
    },
  ];
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const custom = options.onRequest?.(url, init);
    if (custom) return custom;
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
            weeklyOffPolicy: 'FLEXIBLE',
            weeklyOffsPerWeek: 1,
            preferredWeeklyOffWeekdays: [],
          },
        ],
      });
    }
    if (url === '/api/v1/assignments') {
      return jsonResponse({
        items: options.assignments ?? [
          {
            id: 'asg-1',
            employeeId: 'emp-a',
            processId: 'proc-a',
            allocationPercent: 100,
            isBackupOnly: false,
          },
        ],
      });
    }
    if (url === '/api/v1/brands') {
      return jsonResponse({
        items: options.brands ?? [{ id: 'brand-a', name: 'Brand A', isActive: true }],
      });
    }
    if (url === '/api/v1/processes') {
      return jsonResponse({
        items: options.processes ?? [
          {
            id: 'proc-a',
            brandId: 'brand-a',
            processTypeId: 'pt-a',
            name: 'Process A',
            calendarProfileId: 'cal-a',
            minStaffDefault: 1,
            shiftStart: '09:00',
            shiftEnd: '18:00',
            isActive: true,
          },
        ],
      });
    }
    if (url === '/api/v1/calendars') {
      return jsonResponse({
        items: options.calendars ?? [
          {
            id: 'cal-a',
            name: 'All days',
            holidayBehaviour: 'OPERATES',
            days: [1, 2, 3, 4, 5, 6, 7].map((weekday) => ({ weekday, operates: true })),
          },
        ],
      });
    }
    if (url === '/api/v1/rosters/2026-12' && (!init || init.method === undefined)) {
      return jsonResponse({
        roster: {
          month: '2026-12',
          status: 'DRAFT',
          revision: options.revision ?? 1,
          generatedAt: null,
          publishedAt: null,
        },
        entries,
        covers: options.covers ?? [],
        coverage: options.coverage ?? { cells: [], brandDays: [] },
        conflicts: options.conflicts ?? [],
      });
    }
    return jsonResponse({}, 404);
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

describe('TC-16 roster screen', () => {
  beforeEach(() => {
    installDefaultFetch();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('TC-16 shows a no-roster state and opens the generate dialog', async () => {
    const user = userEvent.setup();
    render(<RosterScreen month="2026-12" />);

    expect(await screen.findByText('No roster for 2026-12 yet')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Generate roster' }));
    expect(await screen.findByRole('dialog', { name: 'Generate roster' })).toBeInTheDocument();
  });

  it('TC-16 generates with FULL and shows the result summary', async () => {
    const user = userEvent.setup();
    render(<RosterScreen month="2026-12" />);

    await user.click(await screen.findByRole('button', { name: 'Generate roster' }));
    await user.click(await screen.findByRole('button', { name: 'Generate' }));

    expect(await screen.findByText('Generation complete')).toBeInTheDocument();
    expect(screen.getAllByText('5').length).toBeGreaterThan(0);
    expect(screen.getAllByText('31').length).toBeGreaterThan(0);
  });
});

describe('TC-32 roster views', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('TC-32 shows the same employee status in Company, Pod, Process and Employee views and matrix values in Brand view', async () => {
    const user = userEvent.setup();
    installRosterFetch({
      coverage: {
        cells: [
          {
            processId: 'proc-a',
            brandId: 'brand-a',
            date: '2026-12-01',
            required: 1,
            available: 1,
            status: 'AT_MINIMUM',
            availableEmployeeIds: ['emp-a'],
          },
        ],
        brandDays: [],
      },
    });
    render(<RosterScreen month="2026-12" />);

    expect(await screen.findByLabelText(/Aarav Sharma, 1 Dec 2026, Working/)).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Pod' }));
    expect(screen.getByLabelText(/Aarav Sharma, 1 Dec 2026, Working/)).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Process' }));
    expect(await screen.findByLabelText(/Aarav Sharma, 1 Dec 2026, Working/)).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Employee' }));
    expect(await screen.findByText('Working')).toBeInTheDocument();
    expect(screen.getByText('Leave')).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Brand' }));
    expect(
      await screen.findByRole('link', { name: /Process A, 1 Dec 2026, 1 of 1, at minimum/ }),
    ).toBeInTheDocument();
  });
});

describe('TC-18 day inspector', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('TC-18 opens the drawer for a locked day with disabled toggles and announces the delta after an edit', async () => {
    const user = userEvent.setup();
    installRosterFetch({
      onRequest: (url, init) => {
        if (url === '/api/v1/rosters/2026-12/entries' && init?.method === 'PATCH') {
          return jsonResponse({
            revision: 2,
            entries: [
              {
                id: 'entry-1',
                employeeId: 'emp-a',
                date: '2026-12-01',
                status: 'WEEKLY_OFF',
                origin: 'MANUAL',
              },
            ],
            delta: {
              added: [{ severity: 'ERROR', isRollup: false }],
              removed: [],
              unchangedCount: 0,
            },
            conflicts: [],
          });
        }
        return null;
      },
    });
    render(<RosterScreen month="2026-12" />);

    await user.click(await screen.findByLabelText(/Aarav Sharma, 1 Dec 2026, Working/));
    expect(await screen.findByRole('dialog', { name: /Aarav Sharma/ })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Set weekly off' }));
    const delta = await screen.findByText('0 errors removed · 1 added');
    expect(delta).toHaveAttribute('role', 'status');

    await user.click(screen.getByRole('button', { name: 'Close' }));
    await user.click(await screen.findByLabelText(/Aarav Sharma, 2 Dec 2026, Leave, locked/));
    const dialog = await screen.findByRole('dialog', { name: /Aarav Sharma/ });
    expect(
      within(dialog).getByText(/This day comes from approved input or the calendar/),
    ).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Set weekly off' })).toBeDisabled();
    expect(within(dialog).getByRole('button', { name: 'Set working' })).toBeDisabled();
  });
});

describe('TC-19 publish control', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('TC-19 disables Publish with a reason for non-rollup errors and enables it for rollups, warnings and info only', async () => {
    installRosterFetch({
      conflicts: [
        {
          id: 'error-1',
          code: 'NO_COVERAGE',
          severity: 'ERROR',
          isRollup: false,
          scope: { date: '2026-12-01', processId: 'proc-a' },
        },
      ],
    });
    const first = render(<RosterScreen month="2026-12" />);
    const publish = await screen.findByRole('button', { name: 'Publish' });
    expect(publish).toBeDisabled();
    expect(publish).toHaveAccessibleDescription('1 error blocks publishing');
    first.unmount();

    installRosterFetch({
      conflicts: [
        {
          id: 'rollup-1',
          code: 'CROSS_BRAND_GAP',
          severity: 'ERROR',
          isRollup: true,
          scope: { date: '2026-12-01', employeeId: 'emp-a' },
        },
        {
          id: 'warning-1',
          code: 'PREFERENCE_VIOLATED',
          severity: 'WARNING',
          isRollup: false,
          scope: { date: '2026-12-01', employeeId: 'emp-a' },
        },
        {
          id: 'info-1',
          code: 'SINGLE_POINT_OF_FAILURE',
          severity: 'INFO',
          isRollup: false,
          scope: { brandId: 'brand-a' },
        },
      ],
    });
    render(<RosterScreen month="2026-12" />);
    await waitFor(() => expect(screen.getByRole('button', { name: 'Publish' })).toBeEnabled());
  });
});

describe('TC-46 history drawer', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('TC-46 renders audit entries newest first and loads more with a cursor', async () => {
    const user = userEvent.setup();
    const auditUrls: string[] = [];
    installRosterFetch({
      onRequest: (url) => {
        if (url.startsWith('/api/v1/rosters/2026-12/audit')) {
          auditUrls.push(url);
          if (url.includes('cursor=cursor-1')) {
            return jsonResponse({
              items: [
                {
                  id: 'audit-3',
                  kind: 'GENERATE',
                  summary: 'Generated the month',
                  createdAt: '2026-12-01T10:00:00.000Z',
                },
              ],
              nextCursor: null,
            });
          }
          return jsonResponse({
            items: [
              {
                id: 'audit-2',
                kind: 'MANUAL_EDIT',
                summary: 'Changed 1 Dec to weekly off',
                createdAt: '2026-12-02T10:00:00.000Z',
              },
              {
                id: 'audit-1',
                kind: 'COVER_ADD',
                summary: 'Added a cover',
                createdAt: '2026-12-01T12:00:00.000Z',
              },
            ],
            nextCursor: 'cursor-1',
          });
        }
        return null;
      },
    });
    render(<RosterScreen month="2026-12" />);
    await user.click(await screen.findByRole('button', { name: 'History' }));
    const dialog = await screen.findByRole('dialog', { name: 'History' });
    const items = await within(dialog).findAllByRole('listitem');
    expect(items.map((item) => item.textContent)).toEqual([
      expect.stringContaining('Changed 1 Dec to weekly off'),
      expect.stringContaining('Added a cover'),
    ]);

    await user.click(within(dialog).getByRole('button', { name: 'Load more' }));
    expect(await within(dialog).findByText(/Generated the month/)).toBeInTheDocument();
    expect(within(dialog).getAllByRole('listitem')).toHaveLength(3);
    expect(within(dialog).queryByRole('button', { name: 'Load more' })).not.toBeInTheDocument();
    expect(auditUrls[0]).toBe('/api/v1/rosters/2026-12/audit?limit=50');
    expect(auditUrls[1]).toBe('/api/v1/rosters/2026-12/audit?limit=50&cursor=cursor-1');
  });
});

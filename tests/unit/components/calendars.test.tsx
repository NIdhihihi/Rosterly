// @vitest-environment jsdom
import '../../setup/dom';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { CalendarsScreen } from '@/components/config/calendars-screen';

function mockFetch() {
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.includes('/api/v1/calendars') || url.includes('/api/v1/holidays')) {
      return new Response(JSON.stringify({ items: [] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    return new Response('{}', { status: 200 });
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

describe('TASK-054 calendars screen', () => {
  beforeEach(() => mockFetch());
  afterEach(() => vi.unstubAllGlobals());

  it('TASK-054 shows empty states when there is no data', async () => {
    render(<CalendarsScreen />);
    await waitFor(() => {
      expect(screen.getByText('No calendars yet')).toBeInTheDocument();
      expect(screen.getByText('No holidays yet')).toBeInTheDocument();
    });
  });

  it('TASK-054 opens the new calendar drawer', async () => {
    const user = userEvent.setup();
    render(<CalendarsScreen />);
    await waitFor(() => expect(screen.getByText('No calendars yet')).toBeInTheDocument());
    await user.click(screen.getByRole('button', { name: 'New calendar' }));
    expect(screen.getByRole('dialog', { name: 'New calendar' })).toBeInTheDocument();
  });
});

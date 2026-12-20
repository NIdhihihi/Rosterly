// @vitest-environment jsdom
import '../../setup/dom';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { AppShell } from '@/components/shell/app-shell';

vi.mock('next/navigation', () => ({
  usePathname: () => '/',
  useRouter: () => ({ push: vi.fn() }),
}));

function mockFetch() {
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.includes('/api/v1/settings')) {
      return new Response(JSON.stringify({ item: { timezone: 'Asia/Kolkata' } }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    if (url.includes('/api/v1/rosters')) {
      return new Response(
        JSON.stringify({ items: [{ month: '2026-12', status: 'DRAFT', revision: 1 }] }),
        {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        },
      );
    }
    return new Response('{}', { status: 200 });
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

describe('TASK-051 app shell', () => {
  beforeEach(() => {
    mockFetch();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('TASK-051 shows the permanent demo banner', () => {
    render(<AppShell>content</AppShell>);
    expect(screen.getByText(/Open demo workspace/)).toBeInTheDocument();
  });

  it('TASK-051 renders navigation links', () => {
    render(<AppShell>content</AppShell>);
    expect(screen.getByRole('link', { name: 'Dashboard' })).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'Roster' }).length).toBeGreaterThan(0);
  });

  it('TASK-051 shows the month in the top bar after loading', async () => {
    render(<AppShell>content</AppShell>);
    await waitFor(() => {
      expect(screen.getByText('2026-12')).toBeInTheDocument();
    });
  });

  it('TASK-051 opens the 409 reload dialog on event', async () => {
    const user = userEvent.setup();
    render(<AppShell>content</AppShell>);
    window.dispatchEvent(new Event('rosterly:reload'));
    expect(await screen.findByText(/changed in another tab/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Reload' }));
  });

  it('TASK-051 shows the 429 banner on event', async () => {
    render(<AppShell>content</AppShell>);
    window.dispatchEvent(new CustomEvent('rosterly:ratelimit', { detail: { seconds: 30 } }));
    expect(await screen.findByText(/Too many requests/)).toBeInTheDocument();
    expect(screen.getByText(/30 seconds/)).toBeInTheDocument();
  });
});

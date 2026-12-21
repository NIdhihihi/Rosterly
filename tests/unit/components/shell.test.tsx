// @vitest-environment jsdom
import '../../setup/dom';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { AppShell } from '@/components/shell/app-shell';

const { pushMock } = vi.hoisted(() => ({ pushMock: vi.fn() }));

vi.mock('next/navigation', () => ({
  usePathname: () => '/',
  useRouter: () => ({ push: pushMock }),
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

describe('TC-18 app shell', () => {
  beforeEach(() => {
    pushMock.mockReset();
    mockFetch();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('TC-18 shows the permanent demo banner', () => {
    render(<AppShell>content</AppShell>);
    expect(screen.getByText(/Open demo workspace/)).toBeInTheDocument();
  });

  it('TC-18 renders navigation links', () => {
    render(<AppShell>content</AppShell>);
    expect(screen.getByRole('link', { name: 'Dashboard' })).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'Roster' }).length).toBeGreaterThan(0);
  });

  it('TC-18 shows the month in the top bar after loading', async () => {
    render(<AppShell>content</AppShell>);
    await waitFor(() => {
      expect(screen.getByText('2026-12')).toBeInTheDocument();
    });
  });

  it('TC-40 opens the 409 reload dialog on event', async () => {
    const user = userEvent.setup();
    render(<AppShell>content</AppShell>);
    window.dispatchEvent(new Event('rosterly:reload'));
    expect(await screen.findByText(/changed in another tab/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Reload' }));
  });

  it('SEC-04 shows the 429 banner on event', async () => {
    render(<AppShell>content</AppShell>);
    window.dispatchEvent(new CustomEvent('rosterly:ratelimit', { detail: { seconds: 30 } }));
    expect(await screen.findByText(/Too many requests/)).toBeInTheDocument();
    expect(screen.getByText(/30 seconds/)).toBeInTheDocument();
  });

  it('TC-47 lists existing months from GET /rosters and rejects an invalid month input', async () => {
    const user = userEvent.setup();
    render(<AppShell>content</AppShell>);
    await waitFor(() => expect(screen.getByText('2026-12')).toBeInTheDocument());

    await user.click(screen.getByRole('button', { name: /2026-12/ }));
    expect(await screen.findByText('Existing months')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /DRAFT/ }));
    expect(pushMock).toHaveBeenCalledWith('/rosters/2026-12');

    pushMock.mockClear();
    await user.click(screen.getAllByRole('button', { name: /2026-12/ })[0]!);
    const input = screen.getByLabelText('Choose another month');
    fireEvent.change(input, { target: { value: '2026-13' } });
    await user.click(screen.getByRole('button', { name: 'Go' }));
    expect(pushMock).not.toHaveBeenCalled();

    await user.click(screen.getAllByRole('button', { name: /2026-12/ })[0]!);
    fireEvent.change(screen.getByLabelText('Choose another month'), {
      target: { value: '2027-01' },
    });
    await user.click(screen.getByRole('button', { name: 'Go' }));
    expect(pushMock).toHaveBeenCalledWith('/rosters/2027-01');
  });
});

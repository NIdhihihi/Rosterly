// @vitest-environment jsdom
import '../../setup/dom';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { TeamScreen } from '@/components/config/team-screen';

function mockFetch() {
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.includes('/api/v1/pods')) {
      return new Response(JSON.stringify({ items: [] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    if (url.includes('/api/v1/employees')) {
      return new Response(JSON.stringify({ items: [] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    if (url.includes('/api/v1/assignments')) {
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

describe('TC-22 team screen', () => {
  beforeEach(() => {
    mockFetch();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('TC-22 shows empty states when there is no data', async () => {
    render(<TeamScreen />);
    await waitFor(() => {
      expect(screen.getByText('No pods yet')).toBeInTheDocument();
      expect(screen.getByText('No employees yet')).toBeInTheDocument();
    });
  });

  it('TC-22 opens the new pod drawer', async () => {
    const user = userEvent.setup();
    render(<TeamScreen />);
    await waitFor(() => expect(screen.getByText('No pods yet')).toBeInTheDocument());
    await user.click(screen.getByRole('button', { name: 'New pod' }));
    expect(screen.getByRole('dialog', { name: 'New pod' })).toBeInTheDocument();
  });
});

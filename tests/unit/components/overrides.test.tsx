// @vitest-environment jsdom
import '../../setup/dom';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { OverridesScreen } from '@/components/config/overrides-screen';

function mockFetch() {
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.includes('/api/v1/')) {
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

describe('TASK-054 overrides screen', () => {
  beforeEach(() => mockFetch());
  afterEach(() => vi.unstubAllGlobals());

  it('TASK-054 shows empty state when there is no data', async () => {
    render(<OverridesScreen />);
    await waitFor(() => {
      expect(screen.getByText('No overrides yet')).toBeInTheDocument();
    });
  });

  it('TASK-054 opens the new override drawer', async () => {
    const user = userEvent.setup();
    render(<OverridesScreen />);
    await waitFor(() => expect(screen.getByText('No overrides yet')).toBeInTheDocument());
    await user.click(screen.getByRole('button', { name: 'New override' }));
    expect(screen.getByRole('dialog', { name: 'New override' })).toBeInTheDocument();
  });
});

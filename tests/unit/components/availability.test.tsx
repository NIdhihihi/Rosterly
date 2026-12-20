// @vitest-environment jsdom
import '../../setup/dom';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { AvailabilityScreen } from '@/components/config/availability-screen';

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

describe('TASK-055 availability screen', () => {
  beforeEach(() => mockFetch());
  afterEach(() => vi.unstubAllGlobals());

  it('TASK-055 shows empty state when there is no data', async () => {
    render(<AvailabilityScreen />);
    await waitFor(() => {
      expect(screen.getByText('No leaves yet')).toBeInTheDocument();
    });
  });

  it('TASK-055 opens the new leave drawer', async () => {
    const user = userEvent.setup();
    render(<AvailabilityScreen />);
    await waitFor(() => expect(screen.getByText('No leaves yet')).toBeInTheDocument());
    await user.click(screen.getByRole('button', { name: 'New leave' }));
    expect(screen.getByRole('dialog', { name: 'New leave' })).toBeInTheDocument();
  });
});

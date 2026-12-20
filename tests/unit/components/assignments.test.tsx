// @vitest-environment jsdom
import '../../setup/dom';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { AssignmentsScreen } from '@/components/config/assignments-screen';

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

describe('TASK-053 assignments screen', () => {
  beforeEach(() => {
    mockFetch();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('TASK-053 shows empty state when there is no data', async () => {
    render(<AssignmentsScreen />);
    await waitFor(() => {
      expect(screen.getByText('No assignments yet')).toBeInTheDocument();
    });
  });

  it('TASK-053 opens the new assignment drawer', async () => {
    const user = userEvent.setup();
    render(<AssignmentsScreen />);
    await waitFor(() => expect(screen.getByText('No assignments yet')).toBeInTheDocument());
    await user.click(screen.getByRole('button', { name: 'New assignment' }));
    expect(screen.getByRole('dialog', { name: 'New assignment' })).toBeInTheDocument();
  });
});

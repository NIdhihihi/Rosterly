// @vitest-environment jsdom
import '../../setup/dom';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { BrandsScreen } from '@/components/config/brands-screen';

function mockFetch() {
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.includes('/api/v1/brands')) {
      return new Response(JSON.stringify({ items: [] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    if (url.includes('/api/v1/process-types')) {
      return new Response(JSON.stringify({ items: [] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    if (url.includes('/api/v1/processes')) {
      return new Response(JSON.stringify({ items: [] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    if (url.includes('/api/v1/calendars')) {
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

describe('TASK-053 brands screen', () => {
  beforeEach(() => {
    mockFetch();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('TASK-053 shows empty states when there is no data', async () => {
    render(<BrandsScreen />);
    await waitFor(() => {
      expect(screen.getByText('No process types yet')).toBeInTheDocument();
      expect(screen.getByText('No brands yet')).toBeInTheDocument();
      expect(screen.getByText('No processes yet')).toBeInTheDocument();
    });
  });

  it('TASK-053 opens the new brand drawer', async () => {
    const user = userEvent.setup();
    render(<BrandsScreen />);
    await waitFor(() => expect(screen.getByText('No brands yet')).toBeInTheDocument());
    await user.click(screen.getByRole('button', { name: 'New brand' }));
    expect(screen.getByRole('dialog', { name: 'New brand' })).toBeInTheDocument();
  });
});

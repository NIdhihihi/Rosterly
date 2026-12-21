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

describe('TC-22 brands screen', () => {
  beforeEach(() => {
    mockFetch();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('TC-22 shows empty states when there is no data', async () => {
    render(<BrandsScreen />);
    await waitFor(() => {
      expect(screen.getByText('No process types yet')).toBeInTheDocument();
      expect(screen.getByText('No brands yet')).toBeInTheDocument();
      expect(screen.getByText('No processes yet')).toBeInTheDocument();
    });
  });

  it('TC-22 opens the new brand drawer', async () => {
    const user = userEvent.setup();
    render(<BrandsScreen />);
    await waitFor(() => expect(screen.getByText('No brands yet')).toBeInTheDocument());
    await user.click(screen.getByRole('button', { name: 'New brand' }));
    expect(screen.getByRole('dialog', { name: 'New brand' })).toBeInTheDocument();
  });

  it('SEC-07 renders HTML in a brand name and notes as plain text', async () => {
    const payload = '<script>alert(1)</script>';
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes('/api/v1/brands')) {
          return new Response(
            JSON.stringify({
              items: [
                {
                  id: 'brand-xss',
                  name: payload,
                  notes: '<img src=x onerror=alert(1)>',
                  isActive: true,
                },
              ],
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          );
        }
        return new Response(JSON.stringify({ items: [] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }),
    );
    const { container } = render(<BrandsScreen />);
    expect((await screen.findAllByText(payload)).length).toBeGreaterThan(0);
    expect(container.querySelector('script')).toBeNull();
    expect(container.querySelector('img')).toBeNull();
  });
});

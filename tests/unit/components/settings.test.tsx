// @vitest-environment jsdom
import '../../setup/dom';
import { render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { SettingsScreen } from '@/components/config/settings-screen';

const SETTINGS = {
  weekStartsOn: 1,
  timezone: 'UTC',
  defaultWeeklyOffsPerWeek: 1,
  nonOperatingWeekdaysCountTowardWeeklyOff: false,
  generatorUsesBackupCover: true,
  defaultCoverAllocationPercent: 50,
  maxRepairIterations: 50,
  suggestionsPerConflict: 3,
  autoRepairOnInputChange: true,
};

function mockFetch() {
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.includes('/api/v1/settings')) {
      return new Response(JSON.stringify({ item: SETTINGS }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    return new Response('{}', { status: 200 });
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

describe('TASK-054 settings screen', () => {
  beforeEach(() => mockFetch());
  afterEach(() => vi.unstubAllGlobals());

  it('TASK-054 renders the settings form', async () => {
    render(<SettingsScreen />);
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Save' })).toBeInTheDocument();
    });
  });
});

'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Banner } from '@/components/ui/feedback';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/overlay';
import { cn } from '@/utils/cn';
import { todayIn } from '@/lib/date';
import { ChevronDownIcon } from '@/components/icons';

interface RosterMonth {
  month: string;
  status: string;
  revision: number;
}

const NAV_ITEMS = [
  { label: 'Dashboard', href: (_m: string) => '/' },
  { label: 'Roster', href: (_m: string) => `/rosters/${_m}` },
  { label: 'Conflicts', href: (_m: string) => `/rosters/${_m}/conflicts` },
  { label: 'Changes', href: (_m: string) => `/rosters/${_m}/changes` },
  { label: 'Configure', href: (_m: string) => '/configure/team' },
  { label: 'Design', href: (_m: string) => '/design', devOnly: true },
];

const BOTTOM_TABS = [
  { label: 'Roster', href: (_m: string) => `/rosters/${_m}` },
  { label: 'Conflicts', href: (_m: string) => `/rosters/${_m}/conflicts` },
  { label: 'Changes', href: (_m: string) => `/rosters/${_m}/changes` },
  { label: 'Configure', href: (_m: string) => '/configure/team' },
  { label: 'More', href: (_m: string) => '/' },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [rosters, setRosters] = useState<RosterMonth[]>([]);
  const [timezone, setTimezone] = useState<string>('Asia/Kolkata');
  const [monthOpen, setMonthOpen] = useState(false);
  const [otherMonth, setOtherMonth] = useState('');
  const [reloadOpen, setReloadOpen] = useState(false);
  const [rateLimitSeconds, setRateLimitSeconds] = useState<number | null>(null);

  const monthFromPath = pathname?.startsWith('/rosters/') ? pathname.split('/')[2] : null;
  const todayMonth = monthOfSafe(todayIn(timezone));
  const currentMonth =
    monthFromPath && /^\d{4}-\d{2}$/.test(monthFromPath) ? monthFromPath : todayMonth;

  useEffect(() => {
    let cancelled = false;
    fetch('/api/v1/settings')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled || !data?.item?.timezone) return;
        setTimezone(data.item.timezone);
      })
      .catch(() => {});
    fetch('/api/v1/rosters')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled) return;
        setRosters(Array.isArray(data?.items) ? data.items : []);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  // Expose triggers globally via a simple window event bus.
  useEffect(() => {
    const onReload = () => setReloadOpen(true);
    const onRateLimit = (event: Event) => {
      const detail = (event as CustomEvent).detail as { seconds?: number } | undefined;
      setRateLimitSeconds(detail?.seconds ?? 60);
    };
    window.addEventListener('rosterly:reload', onReload);
    window.addEventListener('rosterly:ratelimit', onRateLimit);
    return () => {
      window.removeEventListener('rosterly:reload', onReload);
      window.removeEventListener('rosterly:ratelimit', onRateLimit);
    };
  }, []);

  const goToMonth = useCallback(
    (month: string) => {
      setMonthOpen(false);
      if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return;
      router.push(`/rosters/${month}`);
    },
    [router],
  );

  const devMode = process.env.NODE_ENV !== 'production';

  return (
    <div className="min-h-screen">
      <Banner>
        Open demo workspace. Data is fictional and anyone with the link can change it.
      </Banner>

      {rateLimitSeconds !== null ? (
        <div className="border-warn/30 bg-warn-bg text-warn border-b px-4 py-2 text-center text-xs">
          Too many requests. Try again in {rateLimitSeconds} seconds.
        </div>
      ) : null}

      <header className="border-border bg-surface border-b">
        <div className="flex items-center gap-3 px-4 py-2.5">
          <Link href="/" className="text-text text-sm font-semibold">
            Rosterly
          </Link>

          <div className="relative">
            <button
              type="button"
              onClick={() => setMonthOpen((open) => !open)}
              className="border-border bg-surface text-text rounded-control inline-flex h-9 items-center gap-1.5 border px-3 text-sm"
              aria-haspopup="menu"
              aria-expanded={monthOpen}
            >
              {currentMonth}
              <ChevronDownIcon className="h-3.5 w-3.5" />
            </button>
            {monthOpen ? (
              <div className="rounded-card border-border bg-surface absolute left-0 z-40 mt-1 w-64 border p-2 shadow-lg">
                <p className="text-muted px-2 py-1 text-xs font-semibold uppercase">
                  Existing months
                </p>
                <div className="max-h-48 overflow-y-auto">
                  {rosters.length === 0 ? (
                    <p className="text-muted px-2 py-1 text-xs">No rosters yet.</p>
                  ) : (
                    rosters.map((item) => (
                      <button
                        key={item.month}
                        type="button"
                        onClick={() => goToMonth(item.month)}
                        className={cn(
                          'text-text hover:bg-bg flex w-full items-center justify-between rounded-[4px] px-2 py-1.5 text-left text-sm',
                          item.month === currentMonth && 'bg-bg',
                        )}
                      >
                        <span>{item.month}</span>
                        <span className="text-muted text-xs">{item.status}</span>
                      </button>
                    ))
                  )}
                </div>
                <div className="border-border mt-2 border-t pt-2">
                  <p className="text-muted px-2 py-1 text-xs font-semibold uppercase">
                    Choose another month
                  </p>
                  <div className="flex gap-2 px-2">
                    <input
                      type="month"
                      aria-label="Choose another month"
                      value={otherMonth}
                      min="2020-01"
                      max="2035-12"
                      onChange={(event) => setOtherMonth(event.target.value)}
                      className="border-border bg-surface text-text rounded-control h-9 flex-1 border px-2 text-sm"
                    />
                    <Button size="sm" onClick={() => goToMonth(otherMonth)}>
                      Go
                    </Button>
                  </div>
                </div>
              </div>
            ) : null}
          </div>

          <span className="text-muted text-xs">
            {currentMonth === todayMonth ? 'Current month' : ''}
          </span>

          <div className="ml-auto flex items-center gap-3">
            <Link href="/help" className="text-muted hover:text-text text-xs">
              Help
            </Link>
          </div>
        </div>
      </header>

      <div className="flex">
        <aside className="border-border bg-surface hidden w-52 shrink-0 border-r md:block">
          <nav aria-label="Main" className="p-3">
            <ul className="space-y-1">
              {NAV_ITEMS.filter((item) => !item.devOnly || devMode).map((item) => (
                <li key={item.label}>
                  <Link
                    href={item.href(currentMonth)}
                    className={cn(
                      'text-text hover:bg-bg rounded-control block px-3 py-2 text-sm',
                      pathname === item.href(currentMonth) && 'bg-bg font-medium',
                    )}
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </aside>

        <main id="main" className="min-w-0 flex-1">
          {children}
        </main>
      </div>

      <nav
        aria-label="Mobile tabs"
        className="border-border bg-surface fixed inset-x-0 bottom-0 z-30 flex border-t md:hidden"
      >
        {BOTTOM_TABS.map((tab) => (
          <Link
            key={tab.label}
            href={tab.href(currentMonth)}
            className="text-muted hover:text-text flex flex-1 flex-col items-center py-2 text-xs"
          >
            {tab.label}
          </Link>
        ))}
      </nav>

      <Modal
        open={reloadOpen}
        onClose={() => setReloadOpen(false)}
        title="Roster changed"
        description="This roster changed in another tab or request. Reload to see the latest state."
        footer={<Button onClick={() => window.location.reload()}>Reload</Button>}
      />
    </div>
  );
}

function monthOfSafe(value: string): string {
  return value.slice(0, 7);
}

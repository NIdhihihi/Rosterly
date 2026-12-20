/**
 * Shared client-side fetch helper.
 *
 * Wraps `fetch` so every screen can use one entry point. On a 409 stale-revision
 * response it asks the app shell to show the reload dialog; on a 429 it asks the
 * shell to show the rate-limit banner with the `Retry-After` value. Callers
 * still inspect the returned `Response` for other statuses.
 */
export function notifyReload(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new Event('rosterly:reload'));
}

export function notifyRateLimit(seconds: number): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent('rosterly:ratelimit', { detail: { seconds } }));
}

export async function apiFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const response = await fetch(input, init);
  if (response.status === 409) {
    notifyReload();
  }
  if (response.status === 429) {
    const retry = Number(response.headers.get('Retry-After') ?? '60');
    notifyRateLimit(Number.isFinite(retry) ? retry : 60);
  }
  return response;
}

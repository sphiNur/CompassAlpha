/**
 * Usage events (`@compass/telemetry` usage.ts) wired to this app: the
 * logger, the taps, the app going to the background, and the answers to
 * its writes.
 */
import { getLogger, UsageTracker, type WriteOutcome } from '@compass/telemetry';

let tracker: UsageTracker | null = null;

/** The tracker, or null before `startUsage` (tests, a logger that failed to start). */
export function usage(): UsageTracker | null {
  return tracker;
}

/** Start once, after the logger: listens for taps and for the page being hidden. */
export function startUsage(): void {
  if (tracker || typeof document === 'undefined') return;
  const logger = getLogger();
  const started = new UsageTracker((kind, event) => logger.log('info', kind, event));
  tracker = started;
  document.addEventListener('click', () => started.tap(), { capture: true, passive: true });
  // Before the logger's own send on hide, so the last page goes with it.
  logger.onHide(() => started.hide());
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') started.show();
  });
}

/** `order.submit` from `…/trpc/order.submit?…`; null for anything else. */
export function procedureOf(url: string): string | null {
  const match = /\/trpc\/([A-Za-z0-9_.]+)(?:[?#]|$)/.exec(url);
  return match?.[1] ?? null;
}

/** What a write's HTTP answer means for the person who made it. */
export function writeOutcome(status: number): WriteOutcome {
  if (status >= 200 && status < 300) return 'ok';
  // The server answered and said no: a conflict, a lost permission, a rule.
  if (status >= 400 && status < 500) return 'refused';
  return 'failed';
}

type Fetch = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;

/**
 * `fetch` for the tRPC client that reports every write (a POST) to the
 * tracker. Reads only the status: the body is the caller's.
 */
export function withWriteResults(inner: Fetch): Fetch {
  return async (input, init) => {
    const procedure =
      init?.method?.toUpperCase() === 'POST'
        ? procedureOf(
            typeof input === 'string' ? input : input instanceof URL ? input.href : input.url,
          )
        : null;
    if (!procedure || !tracker) return inner(input, init);
    const started = performance.now();
    try {
      const response = await inner(input, init);
      tracker.write(
        procedure,
        writeOutcome(response.status),
        performance.now() - started,
        response.status,
      );
      return response;
    } catch (err) {
      // No answer at all. An aborted request was the page's own doing.
      if ((err as { name?: string } | null)?.name !== 'AbortError') {
        tracker?.write(procedure, 'failed', performance.now() - started);
      }
      throw err;
    }
  };
}

/** For a test to put a tracker of its own in place. */
export function setUsageForTest(next: UsageTracker | null): void {
  tracker = next;
}

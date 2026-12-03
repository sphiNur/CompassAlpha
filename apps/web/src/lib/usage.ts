/**
 * Usage events (`@compass/telemetry` usage.ts) wired to this app: the
 * logger, the taps, the app going to the background, and the answers to
 * its writes.
 */
import { getLogger, UsageTracker, type WriteOutcome } from '@compass/telemetry';

let tracker: UsageTracker | null = null;

/**
 * What the app may tell the tracker. Every call is guarded: counting what
 * a person did must never change what they did. A tracker or a logger
 * that throws (a full storage, a bug in the counting) used to throw into
 * the caller, and the caller is a write on its way: the answer to a
 * request that went through was reported to the page as a failure, and a
 * write stored in the outbox was not announced or sent.
 */
export interface Usage {
  openPage(name: string): void;
  tap(): void;
  hide(): void;
  show(): void;
  write(procedure: string, outcome: WriteOutcome, ms: number, status?: number): void;
}

let warned = false;
/** Runs `fn`; a throw is logged to the console once and goes no further. */
function guarded(fn: () => void): void {
  try {
    fn();
  } catch (err) {
    if (warned) return;
    warned = true;
    try {
      console.warn('[usage] an event could not be counted', err);
    } catch {
      /* nothing more to do */
    }
  }
}

const guard: Usage = {
  openPage: (name) => guarded(() => tracker?.openPage(name)),
  tap: () => guarded(() => tracker?.tap()),
  hide: () => guarded(() => tracker?.hide()),
  show: () => guarded(() => tracker?.show()),
  write: (procedure, outcome, ms, status) =>
    guarded(() => tracker?.write(procedure, outcome, ms, status)),
};

/** The app's way to the tracker. Safe to call before `startUsage`, and never throws. */
export function usage(): Usage {
  return guard;
}

/** Start once, after the logger: listens for taps and for the page being hidden. */
export function startUsage(): void {
  if (tracker || typeof document === 'undefined') return;
  guarded(() => {
    const logger = getLogger();
    // `quiet`: these wait for a send they can share (telemetry client `log`).
    tracker = new UsageTracker((kind, event) => logger.log('info', kind, event, { quiet: true }));
    document.addEventListener('click', () => guard.tap(), { capture: true, passive: true });
    // Before the logger's own send on hide, so the last page goes with it.
    logger.onHide(() => guard.hide());
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') guard.show();
    });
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
    let procedure: string | null = null;
    let started = 0;
    guarded(() => {
      if (!tracker || init?.method?.toUpperCase() !== 'POST') return;
      procedure = procedureOf(
        typeof input === 'string' ? input : input instanceof URL ? input.href : input.url,
      );
      started = performance.now();
    });
    if (!procedure) return inner(input, init);
    const name: string = procedure;
    let response: Response;
    try {
      response = await inner(input, init);
    } catch (err) {
      // No answer at all. An aborted request was the page's own doing.
      if ((err as { name?: string } | null)?.name !== 'AbortError') {
        guard.write(name, 'failed', performance.now() - started);
      }
      throw err;
    }
    // Outside the try: a throw while counting an answer that came is not
    // "no answer", and must not reach the caller as one.
    guard.write(name, writeOutcome(response.status), performance.now() - started, response.status);
    return response;
  };
}

/** For a test to put a tracker of its own in place. */
export function setUsageForTest(next: UsageTracker | null): void {
  tracker = next;
}

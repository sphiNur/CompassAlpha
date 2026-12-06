/**
 * Runs a DOM update inside a same-document view transition (UI overhaul B,
 * 2026-11-15; modern-web-guidance: directional-navigation-transitions).
 *
 * - `update` must change the DOM synchronously (wrap a React state change
 *   in flushSync), so the new snapshot is the new page.
 * - `types` (e.g. 'forward', 'backward') select the CSS for the direction
 *   through `:active-view-transition-type()`; a browser without transition
 *   types gets the plain transition, and one without view transitions, a
 *   reduced-motion preference or a hidden page gets the update alone.
 * - `scope` is set as `data-vt` on <html> for the transition's length, so
 *   the CSS names only the elements this transition is about.
 */
import { getLogger } from '@compass/telemetry';
import { prefersReducedMotion } from './reducedMotion';

type StartViewTransition = (arg: (() => void) | { update: () => void; types?: string[] }) => {
  finished: Promise<void>;
  skipTransition?: () => void;
};

/**
 * Owner, 2026-12-06: on one iPhone the page stopped taking taps and
 * scrolls until the Mini App was closed. While a view transition runs the
 * page is drawn from its snapshot and does not take input, so one that
 * never ends looks exactly like that. None should last longer than this:
 * past it the transition is skipped (the new page shows at once) and the
 * event logged, so a stuck one is ended and counted.
 */
export const VIEW_TRANSITION_LIMIT_MS = 3_000;

let runningSince: number | null = null;
let runningScope: string | null = null;

/** The transition running now: its scope and how long it has run; null when none. */
export function viewTransitionState(): { scope: string | null; ms: number } | null {
  return runningSince === null ? null : { scope: runningScope, ms: Date.now() - runningSince };
}

function supportsTypes(): boolean {
  const VT = (globalThis as { ViewTransition?: { prototype: object } }).ViewTransition;
  return !!VT && 'types' in VT.prototype;
}

let running = false;

export function withViewTransition(update: () => void, scope: string, types: string[] = []): void {
  const start = (document as { startViewTransition?: StartViewTransition }).startViewTransition;
  if (!start || running || document.hidden || prefersReducedMotion()) {
    update();
    return;
  }
  const root = document.documentElement;
  root.dataset.vt = scope;
  running = true;
  let transition: ReturnType<StartViewTransition>;
  try {
    transition = supportsTypes()
      ? start.call(document, { update, types })
      : start.call(document, update);
  } catch {
    delete root.dataset.vt;
    running = false;
    update();
    return;
  }
  runningSince = Date.now();
  runningScope = scope;
  const watchdog = setTimeout(() => {
    try {
      getLogger().log('warn', 'ui.stall', {
        action: 'view-transition',
        target: scope,
        data: { ms: VIEW_TRANSITION_LIMIT_MS, hidden: document.hidden },
      });
    } catch {
      /* logger not booted */
    }
    try {
      transition.skipTransition?.();
    } catch {
      /* already over */
    }
  }, VIEW_TRANSITION_LIMIT_MS);
  void transition.finished.finally(() => {
    clearTimeout(watchdog);
    if (root.dataset.vt === scope) delete root.dataset.vt;
    running = false;
    runningSince = null;
    runningScope = null;
  });
}

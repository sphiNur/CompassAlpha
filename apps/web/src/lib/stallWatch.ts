/**
 * Notices a page that stops answering (owner, 2026-12-06: on one iPhone
 * the Mini App took no taps and no scrolls, with no spinner, until it was
 * closed; a reload did not help). Nothing in the logs could say why, so
 * this records, for each stretch the page is in view:
 *
 * - touches (pointerdown) and taps (click) the page received: a finger on
 *   a frozen screen with no touch here means the input never reached the
 *   page; touches without taps mean something in the page swallowed them;
 * - whether frames were drawn (a requestAnimationFrame probe every 2 s)
 *   and how late the timers ran (a busy main thread);
 * - a view transition still running, or one skipped for running too long
 *   (`data-vt-at`, `data-vt-skipped`, lib/viewTransition.ts);
 * - when it is reported, what lies at the middle and near the bottom of
 *   the screen, elements made `inert`, open dialogs, and the page's own
 *   pointer-events and overflow.
 *
 * One `ui.stall` warning when the page goes out of view, and only when
 * something looks wrong; nothing is sent while all is well.
 */
import { getLogger } from '@compass/telemetry';
import { reportDevice } from './deviceInfo';

const PROBE_MS = 2_000;
/** A frame asked for and not drawn by the next probe counts as a stall. */
const QUIET_MS = 10_000;

export interface StretchStats {
  visibleMs: number;
  touches: number;
  taps: number;
  /** Probes whose frame was not drawn before the next probe. */
  frameStalls: number;
  /** Longest wait for a requested frame, in ms. */
  maxFrameMs: number;
  /** Longest delay of the probe timer past its time, in ms. */
  maxTimerLagMs: number;
  /** How long the view transition running at the report had run, in ms. */
  transitionMs: number | null;
  /** A view transition ran too long and was skipped (lib/viewTransition.ts). */
  transitionSkipped?: string | null;
}

/** Why this stretch is worth a report; null when nothing looks wrong. */
export function stallReason(s: StretchStats): string | null {
  if (s.transitionMs !== null && s.transitionMs > 3_000) return 'view-transition';
  if (s.transitionSkipped) return 'view-transition-skipped';
  if (s.frameStalls > 0) return 'no-frames';
  if (s.maxTimerLagMs > 3_000) return 'busy';
  if (s.touches > 0 && s.taps === 0 && s.visibleMs > 5_000) return 'touches-without-taps';
  if (s.touches === 0 && s.taps === 0 && s.visibleMs > QUIET_MS) return 'no-input';
  return null;
}

function describe(el: Element | null): string | null {
  if (!el) return null;
  const id = el.id ? `#${el.id}` : '';
  const cls =
    typeof el.className === 'string' && el.className.trim()
      ? '.' + el.className.trim().split(/\s+/).slice(0, 3).join('.')
      : '';
  return `${el.tagName.toLowerCase()}${id}${cls}`.slice(0, 120);
}

/** What the page looks like to a finger right now. */
export function pageSnapshot(): Record<string, unknown> {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const body = document.body;
  const root = document.getElementById('root');
  const style = (el: Element | null) => (el ? getComputedStyle(el) : null);
  const at = (x: number, y: number) => {
    try {
      return describe(document.elementFromPoint(x, y));
    } catch {
      return null;
    }
  };
  return {
    middle: at(w / 2, h / 2),
    bottom: at(w / 2, h - 40),
    inert: document.querySelectorAll('[inert]').length,
    dialogs: document.querySelectorAll('dialog[open], [role="dialog"], [aria-modal="true"]').length,
    vt: document.documentElement.dataset.vt ?? null,
    bodyPointer: style(body)?.pointerEvents ?? null,
    rootPointer: style(root)?.pointerEvents ?? null,
    bodyOverflow: style(body)?.overflow ?? null,
    htmlOverflow: style(document.documentElement)?.overflow ?? null,
    viewport: `${w}x${h}`,
    path: location.pathname.slice(0, 60),
  };
}

let started = false;

/** Start once, after the logger; reports the device first (lib/deviceInfo.ts). Never throws. */
export function startStallWatch(): void {
  if (started || typeof document === 'undefined') return;
  started = true;
  reportDevice();
  try {
    let since = performance.now();
    let touches = 0;
    let taps = 0;
    let frameStalls = 0;
    let maxFrameMs = 0;
    let maxTimerLagMs = 0;
    let waitingFrame = false;
    let lastProbe = performance.now();

    const reset = () => {
      since = performance.now();
      touches = 0;
      taps = 0;
      frameStalls = 0;
      maxFrameMs = 0;
      maxTimerLagMs = 0;
      waitingFrame = false;
      lastProbe = performance.now();
    };

    document.addEventListener('pointerdown', () => (touches += 1), { capture: true, passive: true });
    document.addEventListener('click', () => (taps += 1), { capture: true, passive: true });

    setInterval(() => {
      if (document.hidden) return;
      const now = performance.now();
      maxTimerLagMs = Math.max(maxTimerLagMs, now - lastProbe - PROBE_MS);
      lastProbe = now;
      if (waitingFrame) frameStalls += 1;
      waitingFrame = true;
      const asked = now;
      requestAnimationFrame(() => {
        waitingFrame = false;
        maxFrameMs = Math.max(maxFrameMs, performance.now() - asked);
      });
    }, PROBE_MS);

    const report = () => {
      const vtAt = Number(document.documentElement.dataset.vtAt);
      const stats: StretchStats = {
        visibleMs: Math.round(performance.now() - since),
        touches,
        taps,
        frameStalls,
        maxFrameMs: Math.round(maxFrameMs),
        maxTimerLagMs: Math.round(Math.max(0, maxTimerLagMs)),
        transitionMs: vtAt > 0 ? Date.now() - vtAt : null,
        transitionSkipped: document.documentElement.dataset.vtSkipped ?? null,
      };
      const reason = stallReason(stats);
      delete document.documentElement.dataset.vtSkipped;
      if (reason) {
        getLogger().log('warn', 'ui.stall', {
          action: reason,
          data: { ...stats, ...pageSnapshot() },
        });
      }
    };

    getLogger().onHide(() => {
      try {
        report();
      } catch {
        /* a report must never cost the page anything */
      }
    });
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') reset();
    });
  } catch {
    /* the watch is optional */
  }
}

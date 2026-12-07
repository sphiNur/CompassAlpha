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
 *
 * 2026-12-07: the first reports had frames drawn, timers on time, no
 * transition and nothing inert, with two touches and no tap in a minute or
 * more, and could not say what the fingers had met. Each touch is now kept
 * with what it landed on and how it ended (`lastTouches`), a short still
 * press on a button that no click follows is counted (`deadTaps`) and
 * reported at once on the third, and the report carries Telegram's own view
 * of the page (expanded, active, viewport). The listeners sit on `window`,
 * ahead of the app's own on `document`, so a tap the app cancels
 * (hooks/useScrollTapSuppression.ts) is still seen as one.
 */
import { getLogger } from '@compass/telemetry';
import { reportDevice } from './deviceInfo';
import { getTg } from './telegram';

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
  /** Short still presses on a button, link or field that no click followed. */
  deadTaps?: number;
}

/** One touch of the stretch, as the page saw it. */
export interface TouchNote {
  /** Milliseconds into the stretch. */
  at: number;
  /** What it landed on. */
  on: string | null;
  /** A button, link or field (or something inside one). */
  control: boolean;
  /** How it ended; null while the finger is, as far as the page knows, still down. */
  end: 'up' | 'cancel' | null;
  /** How long it lasted, in ms. */
  ms: number | null;
  /** The farthest it moved from where it began, in px. */
  moved: number;
  /** A click followed. */
  click: boolean;
}

/** A press this short and this still on a control is a tap; a click is due. */
const TAP_MAX_MS = 700;
const TAP_MAX_MOVE_PX = 10;

/** A finished touch that should have made a click, and did not. */
export function isDeadTap(t: TouchNote): boolean {
  return (
    t.control &&
    t.end === 'up' &&
    !t.click &&
    t.ms !== null &&
    t.ms <= TAP_MAX_MS &&
    t.moved <= TAP_MAX_MOVE_PX
  );
}

/** Why this stretch is worth a report; null when nothing looks wrong. */
export function stallReason(s: StretchStats): string | null {
  if (s.transitionMs !== null && s.transitionMs > 3_000) return 'view-transition';
  if (s.transitionSkipped) return 'view-transition-skipped';
  if (s.frameStalls > 0) return 'no-frames';
  if (s.maxTimerLagMs > 3_000) return 'busy';
  if ((s.deadTaps ?? 0) >= 2) return 'dead-taps';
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
    focus: document.hasFocus(),
    visual: visualViewport
      ? `${Math.round(visualViewport.width)}x${Math.round(visualViewport.height)}+${Math.round(visualViewport.offsetTop)}@${Math.round(visualViewport.scale * 100) / 100}`
      : null,
    tg: telegramView(),
  };
}

/** How Telegram says it is showing the page; null outside Telegram. */
function telegramView(): Record<string, unknown> | null {
  const tg = getTg() as Record<string, unknown> | null;
  if (!tg) return null;
  const view: Record<string, unknown> = {};
  for (const key of [
    'isExpanded',
    'isActive',
    'isFullscreen',
    'viewportHeight',
    'viewportStableHeight',
    'isVerticalSwipesEnabled',
    'isClosingConfirmationEnabled',
  ]) {
    const value = tg[key];
    if (typeof value === 'boolean' || typeof value === 'number') view[key] = value;
  }
  return view;
}

const CONTROL = 'button, a, input, select, textarea, label, [role="button"], [role="tab"], [role="radio"]';
/** How many touches of a stretch are kept: the first two and the latest ones. */
const KEPT_TOUCHES = 8;
/** A click comes within this long of the finger lifting, or not at all. */
const CLICK_DUE_MS = 600;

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
    let notes: TouchNote[] = [];
    const open = new Map<number, { note: TouchNote; x: number; y: number; t: number }>();
    let lastEnded: { note: TouchNote; t: number } | null = null;
    let deadTaps = 0;
    let saidDead = false;

    const reset = () => {
      since = performance.now();
      touches = 0;
      taps = 0;
      frameStalls = 0;
      maxFrameMs = 0;
      maxTimerLagMs = 0;
      waitingFrame = false;
      lastProbe = performance.now();
      notes = [];
      open.clear();
      lastEnded = null;
      deadTaps = 0;
      saidDead = false;
    };

    const stats = (): StretchStats => {
      const vtAt = Number(document.documentElement.dataset.vtAt);
      return {
        visibleMs: Math.round(performance.now() - since),
        touches,
        taps,
        frameStalls,
        maxFrameMs: Math.round(maxFrameMs),
        maxTimerLagMs: Math.round(Math.max(0, maxTimerLagMs)),
        transitionMs: vtAt > 0 ? Date.now() - vtAt : null,
        transitionSkipped: document.documentElement.dataset.vtSkipped ?? null,
        deadTaps,
      };
    };

    const send = (reason: string) => {
      getLogger().log('warn', 'ui.stall', {
        action: reason,
        data: { ...stats(), lastTouches: notes, ...pageSnapshot() },
      });
    };

    /** The click due after `ended` did not come: count it, and say so on the third. */
    const settle = (ended: { note: TouchNote; t: number }) => {
      if (lastEnded === ended) lastEnded = null;
      if (!isDeadTap(ended.note)) return;
      deadTaps += 1;
      if (deadTaps >= 3 && !saidDead) {
        saidDead = true;
        try {
          send('dead-taps');
        } catch {
          /* a report must never cost the page anything */
        }
      }
    };

    const quiet = { capture: true, passive: true } as const;
    window.addEventListener(
      'pointerdown',
      (e) => {
        touches += 1;
        if (e.pointerType === 'mouse') return;
        const el = e.target instanceof Element ? e.target : null;
        const control = el?.closest(CONTROL) ?? null;
        const note: TouchNote = {
          at: Math.round(performance.now() - since),
          on: describe(el),
          // A disabled button makes no click, and none is due.
          control: control !== null && !control.matches(':disabled'),
          end: null,
          ms: null,
          moved: 0,
          click: false,
        };
        // The first two stay: the reports so far had two touches and no more.
        if (notes.length >= KEPT_TOUCHES) notes.splice(2, 1);
        notes.push(note);
        open.set(e.pointerId, { note, x: e.clientX, y: e.clientY, t: performance.now() });
      },
      quiet,
    );
    window.addEventListener(
      'pointermove',
      (e) => {
        const o = open.get(e.pointerId);
        if (!o) return;
        const d = Math.round(Math.hypot(e.clientX - o.x, e.clientY - o.y));
        if (d > o.note.moved) o.note.moved = d;
      },
      quiet,
    );
    const end = (how: 'up' | 'cancel') => (e: PointerEvent) => {
      const o = open.get(e.pointerId);
      if (!o) return;
      open.delete(e.pointerId);
      o.note.end = how;
      o.note.ms = Math.round(performance.now() - o.t);
      if (how !== 'up') return;
      const ended = { note: o.note, t: performance.now() };
      lastEnded = ended;
      setTimeout(() => settle(ended), CLICK_DUE_MS);
    };
    window.addEventListener('pointerup', end('up'), quiet);
    window.addEventListener('pointercancel', end('cancel'), quiet);
    window.addEventListener(
      'click',
      () => {
        taps += 1;
        if (lastEnded && performance.now() - lastEnded.t <= CLICK_DUE_MS) {
          lastEnded.note.click = true;
        }
      },
      quiet,
    );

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
      const reason = stallReason(stats());
      if (reason) send(reason);
      delete document.documentElement.dataset.vtSkipped;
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

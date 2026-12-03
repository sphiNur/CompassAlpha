import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { PageMainButtonState } from '../../hooks/usePageMainButton';
import { haptic } from '../../lib/telegram';
import { IconCheck, IconRun, IconSend, IconTruck, Spinner, useTapGuard } from '@compass/ui';
import { useAppMutating } from '../../hooks/useAppMutating';
import { useI18n } from '../../hooks/useI18n';
import { announce } from '../../lib/announce';
import { usePageMainButtonState, type PageMainButtonIcon } from '../../hooks/usePageMainButton';
import { mainButtonInsetOf, publishMainButtonInset } from '../../lib/mainButtonInset';
import { navBadgeCountText } from '../../lib/navBadgeLook';
import { flipDock } from './dockFlip';

/**
 * In-DOM page primary action button (M3.49, 2026-05-23). Reads from the
 * module-level store written by usePageMainButton(). Renders nothing
 * when no page has registered an action. When a page sets one, the
 * button floats in the shell's dock (Shell.tsx) over the nav capsule.
 *
 * 2026-12: a button with its words on it, as wide as the dock, on its own
 * line over the capsule ("Submit order (3)", "Confirm receipt"). From
 * 2026-11-14 it was a circle with an icon on the capsule's row, its words
 * only an accessible name, and why it was inactive showed for a few
 * seconds after a tap (2026-11-15). People new to a store could not tell
 * what the circle did, so the words are back, and the reason stays on
 * the screen while the button is inactive.
 *
 * Telegram's native MainButton is kept permanently hidden (effect
 * below) so the two don't compete for the bottom-of-screen slot.
 *
 * Review COREWEB1-10 (2026-11-12): out of Shell.tsx.
 */
export function PageMainButton() {
  const current = usePageMainButtonState();
  // Owner 2026-11-16 ("ghosting when the button comes and goes"): when a
  // page drops its button, the last one stays for LEAVE_MS with
  // data-leaving, shrinking away while the capsule widens
  // (styles/index.css), instead of vanishing in one frame.
  const leaving = useLeaving(current);
  const state = current?.visible ? current : leaving;
  // M3.50: also guard against re-tap during any in-flight mutation
  // (not just the one this button started). Without this guard, the
  // user could tap Save, then while it's processing tap a
  // sibling-screen's main button (e.g. switch tab → submit there)
  // and create a race.
  const busy = useAppMutating();
  // DLV-4 / BUY-12: a double tap fired twice before `busy` disabled it.
  const guardTap = useTapGuard();
  const i18n = useI18n();
  // Review MWB-10 (modern-web-guidance: progress): while a write is in
  // flight the button stays focusable (aria-disabled, the click dropped)
  // instead of `disabled`, which threw focus off it, and "Please wait…"
  // is said through the app's polite region when this button's press
  // started it. aria-busy alone is barely read.
  const buttonRef = useRef<HTMLButtonElement>(null);
  const pressedAt = useRef(0);
  const wasBusy = useRef(busy);
  useEffect(() => {
    const started = busy && !wasBusy.current;
    wasBusy.current = busy;
    if (!started) return;
    const focused = !!buttonRef.current && document.activeElement === buttonRef.current;
    if (mainButtonSaysBusy(focused, pressedAt.current, Date.now())) {
      announce(i18n.t('common.busy'));
    }
  }, [busy, i18n]);
  // Permanently hide Telegram's native MainButton — we render our
  // own in-DOM equivalent beside the bottom nav. The hide() call is
  // idempotent on the SDK side.
  useEffect(() => {
    const tg = typeof window !== 'undefined' ? window.Telegram?.WebApp : null;
    if (!tg) return;
    tg.MainButton.hide();
  }, [state?.visible]);

  // 2026-10-21 FE-05: publish what the button adds above the nav as
  // --app-main-btn-h, so the toast stack (anchored above the nav) and the
  // room <main> keeps under its last content clear it. 2026-11-14: on the
  // nav's row that is nothing, or the hint over the row; without the nav,
  // the dock from the button's (or the hint's) top (mainButtonInsetOf).
  const colRef = useRef<HTMLDivElement>(null);
  const hintRef = useRef<HTMLParagraphElement>(null);
  // Only the live button holds the dock open; a leaving one gives the
  // room back at once, so the capsule widens while it shrinks.
  const shown = Boolean(current?.visible);
  const interactable = !!state && state.active && !busy;
  const hint = state && !interactable && !busy ? state.inactiveHint : undefined;
  // 2026-12: the reason is on the screen for as long as the button is
  // inactive, over it (it showed for a few seconds after a tap). Screen
  // readers get it as the button's description as before.
  // Not when it only repeats the button's words.
  const hasHint = !!hint && hint !== state?.text;
  // `data-main-button` on <html> says a page has a main button. Owner
  // 2026-11-16: the dock moves to its new layout by FLIP (dockFlip.ts),
  // not by animating sizes. Before the inset measure below, which reads
  // the new layout.
  useLayoutEffect(() => {
    const html = document.documentElement;
    if (html.hasAttribute('data-main-button') === shown) return;
    flipDock(document.querySelector<HTMLElement>('.app-dock'), () => {
      html.toggleAttribute('data-main-button', shown);
    });
  }, [shown]);
  useLayoutEffect(() => () => document.documentElement.removeAttribute('data-main-button'), []);
  // The inset the page keeps for the button (lib/mainButtonInset).
  useLayoutEffect(() => {
    const col = colRef.current;
    if (!shown || !col) {
      publishMainButtonInset(0);
      return;
    }
    const dock = col.closest<HTMLElement>('.app-dock');
    const measure = () => {
      const nav = dock?.querySelector<HTMLElement>('.app-nav') ?? null;
      const hintEl = hintRef.current;
      const top = Math.min(
        col.getBoundingClientRect().top,
        hintEl ? hintEl.getBoundingClientRect().top : Infinity,
      );
      publishMainButtonInset(
        mainButtonInsetOf({
          navTop: nav ? nav.getBoundingClientRect().top : null,
          contentTop: top,
          dockBottom: (dock ?? col).getBoundingClientRect().bottom,
        }),
      );
    };
    // MWG delta audit (2026-11-16, identify-inp-causes): no synchronous
    // measure() here: it read three rects straight after the <html>
    // attribute above, a forced layout inside the commit (and inside the
    // tab change's view transition). ResizeObserver's first callback runs
    // after layout and before paint, so the inset is still there in the
    // first frame. Without ResizeObserver, measure once after layout.
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    if (!ro) requestAnimationFrame(measure);
    ro?.observe(col);
    if (dock) ro?.observe(dock);
    if (hintRef.current) ro?.observe(hintRef.current);
    return () => {
      ro?.disconnect();
      publishMainButtonInset(0);
    };
  }, [shown, hasHint]);

  if (!state || !state.visible) return null;
  // A11Y-2: an inactive button whose page can say why stays in the Tab
  // order (aria-disabled) and points at the problem when used.
  const explains = !interactable && !busy && (!!state.onInactiveClick || !!hint);
  const Icon = MAIN_BUTTON_ICONS[state.icon] ?? IconCheck;
  // The button floats in the dock with the nav capsule (Shell.tsx), after
  // it in the Tab order and drawn on the line over it, as wide as the
  // dock: the action's icon, its words, and a count the words do not say
  // already. Swipes between tabs never start here: the dock is outside
  // the pager (SwipePager.tsx).
  return (
    <div ref={colRef} className="app-dock-action">
      {hint ? (
        <span id="page-main-button-hint" className="sr-only">
          {hint}
        </span>
      ) : null}
      {hasHint ? (
        <p
          ref={hintRef}
          aria-hidden
          data-testid="page-main-button-hint"
          className="app-dock-hint text-center text-old-label text-[var(--c-fg-muted)]"
        >
          {hint}
        </p>
      ) : null}
      <div className="app-main-capsule">
        <button
          ref={buttonRef}
          type="button"
          data-leaving={leaving && !shown ? '' : undefined}
          // A leaving button is a picture of the last one: not tappable,
          // not read, out of the Tab order.
          aria-hidden={leaving && !shown ? true : undefined}
          data-testid={leaving && !shown ? undefined : 'page-main-button'}
          aria-label={state.text}
          disabled={(leaving && !shown) || (!interactable && !explains && !busy) || undefined}
          aria-disabled={explains || busy || undefined}
          aria-describedby={hint ? 'page-main-button-hint' : undefined}
          onClick={
            busy
              ? undefined
              : explains
                ? () => state.onInactiveClick?.()
                : () => {
                    pressedAt.current = Date.now();
                    // UI overhaul B (2026-11-15): the page's main action.
                    haptic('medium');
                    guardTap(state.onClick, state.text)?.();
                  }
          }
          aria-busy={busy || undefined}
          className={
            'app-main-btn press relative flex items-center justify-center gap-2 rounded-[var(--r-pill)] px-5 text-old-body font-semibold ' +
            (interactable
              ? 'bg-[var(--c-action)] text-[var(--c-action-fg)] active:opacity-80'
              : 'bg-[var(--c-surface-2)] text-[var(--c-fg-muted)]')
          }
        >
          {/* Review MWB-10 (V5, modern-web-guidance: progress): a busy main
                button shows the kit spinner, here in the icon's place. */}
          <span aria-hidden className="inline-flex flex-none">
            {busy ? <Spinner size={20} /> : <Icon size={20} />}
          </span>
          {/* One line; a name too long for a narrow phone ends in "…" and
              is whole in the accessible name. */}
          <span aria-hidden data-testid="page-main-button-text" className="min-w-0 truncate">
            {state.text}
          </span>
          {/* A count the words do not say already ("Submit order (3)"
              does): after them, in the button's own colours. */}
          {state.badge && !state.text.includes(String(state.badge)) ? (
            <span
              aria-hidden
              data-testid="page-main-button-badge"
              className={
                'min-w-6 flex-none rounded-full px-1.5 text-center text-old-label font-semibold tabular-nums ' +
                (interactable
                  ? 'bg-[var(--c-action-fg)] text-[var(--c-action)]'
                  : 'bg-[var(--c-fg-muted)] text-[var(--c-surface-2)]')
              }
            >
              {navBadgeCountText(state.badge)}
            </span>
          ) : null}
        </button>
      </div>
    </div>
  );
}

/** The button's icon per action (usePageMainButton's `icon`). */
const MAIN_BUTTON_ICONS: Record<PageMainButtonIcon, typeof IconCheck> = {
  check: IconCheck,
  send: IconSend,
  cart: IconRun,
  truck: IconTruck,
};

/**
 * Review MWB-10: whether the write that just started is said: the main
 * button has focus, or was pressed in the last second (a tap on a phone
 * does not always focus it). A write from elsewhere says nothing here.
 */
export function mainButtonSaysBusy(focused: boolean, pressedAt: number, now: number): boolean {
  return focused || (pressedAt > 0 && now - pressedAt <= 1000);
}

/** How long a dropped main button takes to shrink away (--t-base). */
export const LEAVE_MS = 240;

/**
 * The button state to keep drawing after the page dropped it: the last
 * visible one, for LEAVE_MS, then null. Worked out while rendering, so
 * the button is never gone for a frame before it starts to leave. Null
 * at once under reduced motion, where nothing would animate.
 */
function useLeaving(current: PageMainButtonState | null): PageMainButtonState | null {
  const last = useRef<PageMainButtonState | null>(null);
  const [, setGone] = useState(0);
  const visible = Boolean(current?.visible);
  if (visible) last.current = current;
  const leaving = !visible && last.current && !prefersReducedMotion() ? last.current : null;
  if (!visible && !leaving) last.current = null;
  useEffect(() => {
    if (!leaving) return;
    const timer = setTimeout(() => {
      last.current = null;
      setGone((n) => n + 1);
    }, LEAVE_MS);
    return () => clearTimeout(timer);
  }, [leaving]);
  return leaving;
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

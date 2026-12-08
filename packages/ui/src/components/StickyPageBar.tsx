import { useEffect, useRef, type ReactNode } from 'react';
import { cn } from '../cn';

/**
 * StickyPageBar — the page's sticky top strip: the SearchInput+ChipBar
 * on Order, the state switch on Approval, the run-date on Confirm/Run.
 *
 * Owns the chrome that was copy-pasted verbatim into 4 pages: `sticky
 * top-0 z-[1]` + `border-b divider` + `bg-bg` + `px-4 py-2`.
 *
 * It used to also carry inline `--app-chrome-pad-*` padding to clear
 * Telegram's Close / ⋯ buttons. Removed 2026-07-30: those buttons
 * overlay the RESERVED STRIP that Shell renders above `<main>`, and
 * this bar renders below that strip — it was never underneath them.
 * The padding bought nothing and cost a lot: on a 392-px Telegram
 * viewport it inset the search field and category chips 56px/96px
 * while the SKU rows immediately beneath used px-4, so the filters sat
 * 40px/80px narrower than the list they filter and the chip row was
 * clipped mid-character on the right. Clearing the chrome is the
 * strip's job (see apps/web/src/app/shell/TopBar.tsx); everything below
 * it is ordinary page content and uses ordinary page padding.
 *
 * `direction`:
 *   - 'row' (default) — horizontal `items-center` strip (Confirm/Run
 *     run-date + toggles). Pass a min-height via `className` if the
 *     strip must reserve height when its content is short.
 *   - 'col' — stacked (Order's SearchInput over ChipBar, Approval's
 *     state switch).
 *
 * From the 2026-07 frontend audit (T2 primitive-gap: sticky top strip).
 */
/** Below this viewport height the bar stops being sticky. */
export const STICKY_BAR_SHORT_VIEWPORT = '[@media(max-height:500px)]:static';

export interface StickyPageBarProps {
  children: ReactNode;
  direction?: 'row' | 'col';
  className?: string;
}

/** The CSS variable <main>'s scroll-padding-top reads (apps/web styles). */
export const STICKY_BAR_HEIGHT_VAR = '--app-sticky-bar-h';

/** On <html> while a page has a pinned bar (read by apps/web styles). */
export const PINNED_BAR_ATTR = 'data-pinned-bar';

type AttrRoot = Pick<HTMLElement, 'setAttribute' | 'removeAttribute'>;
const pinnedBars = new WeakMap<AttrRoot, number>();

/**
 * Says on `root` that a pinned bar is on the page, until the returned
 * function is called. Counted, so a page that mounts its bar before the
 * previous page's bar is gone keeps the mark.
 */
export function markPinnedBar(root: AttrRoot): () => void {
  pinnedBars.set(root, (pinnedBars.get(root) ?? 0) + 1);
  root.setAttribute(PINNED_BAR_ATTR, '');
  let done = false;
  return () => {
    if (done) return;
    done = true;
    const left = (pinnedBars.get(root) ?? 1) - 1;
    pinnedBars.set(root, left);
    if (left <= 0) root.removeAttribute(PINNED_BAR_ATTR);
  };
}

/**
 * Owner 2026-12-08 ("the category bar floats over the list"): the page
 * scrolls under the top of the screen (Shell's top inset), and a pinned
 * bar stops below that inset, so rows that had passed under the bar came
 * out again above it. While a pinned bar is on the page the app's top
 * veil is solid (styles/index.css reads PINNED_BAR_ATTR): rows end at the
 * bar's lower edge. Exported for a bar that is not a StickyPageBar;
 * `active` is whether that bar is drawn.
 */
export function usePinnedBarMark(active = true) {
  useEffect(() => {
    const root = typeof document === 'undefined' ? null : document.documentElement;
    if (!active || !root) return;
    return markPinnedBar(root);
  }, [active]);
}

/**
 * Review MWC-06 (modern-web-guidance: state-aware-sticky-headers): the
 * pinned bar is up to ~100 px tall on Order, and a row reached by
 * keyboard or find could scroll in under it (WCAG 2.4.11). The bar
 * publishes its height for <main>'s scroll-padding-top while it is on
 * the page. Nothing is drawn differently.
 */
function usePublishHeight() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    const root = typeof document === 'undefined' ? null : document.documentElement;
    if (!el || !root) return;
    const publish = () => root.style.setProperty(STICKY_BAR_HEIGHT_VAR, `${el.offsetHeight}px`);
    publish();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(publish);
    observer?.observe(el);
    return () => {
      observer?.disconnect();
      root.style.removeProperty(STICKY_BAR_HEIGHT_VAR);
    };
  }, []);
  return ref;
}

export function StickyPageBar({ children, direction = 'row', className }: StickyPageBarProps) {
  const ref = usePublishHeight();
  usePinnedBarMark();
  return (
    <div
      ref={ref}
      className={cn(
        // Owner 2026-11-16: glass (.app-glass-bar, tokens.css), so the
        // rows that pass under it show through blurred instead of meeting
        // an opaque band. top-0 is the scroller's padding edge, which is
        // already below the top of the screen (<main>'s padding-top);
        // above it the top veil is solid while the bar is on the page
        // (usePinnedBarMark).
        'app-glass-bar sticky top-0 z-[1] border-b border-[var(--c-divider)] px-4 py-2',
        // A11Y-1 (2026-10-31): on a short viewport (a phone at 200% zoom
        // is ~420 CSS px tall, or landscape) the bar scrolls away with the
        // content. Pinned, it took ~100 px of the ~240 left between the
        // header, the main button and the nav.
        STICKY_BAR_SHORT_VIEWPORT,
        direction === 'col' ? 'flex flex-col gap-2' : 'flex items-center gap-2',
        className,
      )}
    >
      {children}
    </div>
  );
}

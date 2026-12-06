/**
 * "Hotel · 3 Dec": the store a page is working in, and the day, as the
 * first line of the page.
 *
 * The store had no place on screen since the top bar went (2026-11-15):
 * someone with several stores ordered, received, approved and closed the
 * day without the page saying for which one, and the "pick a store first"
 * state pointed at a store name that was not there. This restores the
 * label, on the pages where the store decides what is written.
 *
 * A label for everyone. For a person who can switch store it is also the
 * way to the picker that settings already has (StorePickerSection).
 *
 * 2026-12-07: drawn on the page's first line, between the section's page
 * switch and the Settings button (app/shell/ShellHeader.tsx), not on a
 * line of its own under it. The page still renders this component, with
 * its day, where and when it has a store to name; the component puts
 * itself into the first line's box. Outside the shell (no such box) it is
 * drawn where it stands.
 */
import { useLayoutEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { IconChevronRight, Sheet } from '@compass/ui';
import { useAuthStore } from '../stores/authStore';
import { useDateFormat, useI18n } from '../hooks/useI18n';
import type { DateValue } from '../lib/dateFormat';
import { NO_STORES, useCanSeeStorePicker, useStoreContext } from '../hooks/useStoreContext';
import { storeLineName } from '../lib/storeContext';
import { StorePickerSection } from './StoreSwitcher';

const LINE = 'min-w-0 truncate text-old-body font-semibold text-[var(--c-fg)]';

/**
 * The box of the open page's first line. `#main-content` is the page on
 * screen: the still picture of a neighbour that a swipe shows keeps its
 * classes but not its ids (app/shell/SwipePager.tsx).
 */
const FIRST_LINE = '#main-content .app-lead';

/**
 * Draws `children` in the first line's box. Nothing on the first render:
 * the box is looked up once the page is in the document, before the
 * browser paints, so the line never shows in one place and then the other.
 */
function OnFirstLine({ children }: { children: ReactNode }) {
  const [place, setPlace] = useState<Element | null | undefined>(undefined);
  useLayoutEffect(() => {
    setPlace(document.querySelector(FIRST_LINE));
  }, []);
  if (place === undefined) return null;
  return place ? createPortal(children, place) : children;
}

export function PageStoreLine({
  date,
  className,
}: {
  /** The day the page is working on (a calendar date); left out when it has none. */
  date?: DateValue | null;
  className?: string;
}) {
  const i18n = useI18n();
  const dates = useDateFormat();
  const storeCtx = useStoreContext();
  const stores = useAuthStore((s) => s.session?.stores ?? NO_STORES);
  const canSwitch = useCanSeeStorePicker();
  const [open, setOpen] = useState(false);

  const name = storeLineName(storeCtx, stores, i18n.t('storeSwitcher.allOrgStores'));
  if (name === null) return null;
  const text = date ? `${name} · ${dates.calendarDay(date)}` : name;

  if (!canSwitch) {
    return (
      <OnFirstLine>
        <p data-testid="page-store-line" className={`${LINE} ${className ?? ''}`}>
          {text}
        </p>
      </OnFirstLine>
    );
  }
  return (
    <>
      <OnFirstLine>
        <button
          type="button"
          data-testid="page-store-line"
          aria-label={i18n.t('storeSwitcher.aria', { name: text })}
          aria-haspopup="dialog"
          onClick={() => setOpen(true)}
          // -my-1: a 44px tap area in a 36px line, the Settings button's height.
          className={`-my-1 flex min-h-11 min-w-0 max-w-full items-center gap-1 text-left ${className ?? ''}`}
        >
          <span className={LINE}>{text}</span>
          <IconChevronRight
            aria-hidden
            className="size-4 shrink-0 rotate-90 text-[var(--c-fg-muted)]"
          />
        </button>
      </OnFirstLine>
      <Sheet open={open} onOpenChange={setOpen} title={i18n.t('storeSwitcher.title')}>
        <StorePickerSection onClose={() => setOpen(false)} showLabel={false} />
      </Sheet>
    </>
  );
}

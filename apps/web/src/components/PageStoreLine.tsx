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
 */
import { useState } from 'react';
import { IconChevronRight, Sheet } from '@compass/ui';
import { useAuthStore } from '../stores/authStore';
import { useDateFormat, useI18n } from '../hooks/useI18n';
import type { DateValue } from '../lib/dateFormat';
import { NO_STORES, useCanSeeStorePicker, useStoreContext } from '../hooks/useStoreContext';
import { storeLineName } from '../lib/storeContext';
import { StorePickerSection } from './StoreSwitcher';

const LINE = 'min-w-0 truncate text-old-body font-semibold text-[var(--c-fg)]';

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
      <p data-testid="page-store-line" className={`${LINE} ${className ?? ''}`}>
        {text}
      </p>
    );
  }
  return (
    <>
      <button
        type="button"
        data-testid="page-store-line"
        aria-label={i18n.t('storeSwitcher.aria', { name: text })}
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
        className={`-my-1 flex min-h-11 max-w-full items-center gap-1 self-start text-left ${className ?? ''}`}
      >
        <span className={LINE}>{text}</span>
        <IconChevronRight
          aria-hidden
          className="size-4 shrink-0 rotate-90 text-[var(--c-fg-muted)]"
        />
      </button>
      <Sheet open={open} onOpenChange={setOpen} title={i18n.t('storeSwitcher.title')}>
        <StorePickerSection onClose={() => setOpen(false)} showLabel={false} />
      </Sheet>
    </>
  );
}

/**
 * The first line of every screen of the new interface (P2-03): Back
 * where the host has none, the store in view (with the others to pick
 * from), the business day, what has not reached the server yet, and the
 * person, which opens Me.
 */
import { useState } from 'react';
import { Avatar, IconCheck, IconChevronRight, Sheet } from '@compass/ui';
import { useI18n } from '../../hooks/useI18n';
import type { Unsynced } from '../data/useUnsynced';

export interface HeaderStore {
  id: string;
  name: string;
}

export interface HeaderProps {
  /** What the screen is; read out as the page's heading. */
  title: string;
  /** The store in view, on a store's screen. */
  store: HeaderStore | null;
  /** The stores this screen can be opened for; two or more make a picker. */
  stores: readonly HeaderStore[];
  /** The business day, already written out. */
  dateText: string;
  unsynced: Unsynced;
  person: { name: string; avatarUrl: string | null };
  /** Draw Back and call this; null where there is no way up or the host draws it. */
  onBack: (() => void) | null;
  onPickStore(storeId: string): void;
  onOpenUnsynced(): void;
  onOpenMe(): void;
  /** CSS length for the room above the line. */
  topInset: string;
}

const ROUND =
  'flex h-11 min-w-11 flex-none items-center justify-center rounded-full active:bg-[var(--c-surface-2)]';

export function Header(props: HeaderProps) {
  const i18n = useI18n();
  const [picking, setPicking] = useState(false);
  const { store, stores, unsynced } = props;
  const canPick = store !== null && stores.length > 1;
  const notSent = unsynced.waiting + unsynced.held;

  return (
    <header
      data-testid="next-header"
      className="flex-none bg-[var(--c-bg)]"
      style={{
        paddingTop: props.topInset,
        paddingLeft: 'calc(var(--app-safe-left, 0px) + 8px)',
        paddingRight: 'calc(var(--app-safe-right, 0px) + 8px)',
      }}
    >
      <div className="flex h-12 items-center gap-1">
        {props.onBack ? (
          <button
            type="button"
            data-testid="next-back"
            aria-label={i18n.t('next.header.back')}
            onClick={props.onBack}
            className={ROUND}
          >
            <IconChevronRight size={22} className="rotate-180" />
          </button>
        ) : null}
        <div className="flex min-w-0 flex-1 items-center gap-2 ps-2">
          {store ? (
            <>
              <h1 className="sr-only">{props.title}</h1>
              {canPick ? (
                <button
                  type="button"
                  data-testid="next-store"
                  aria-haspopup="dialog"
                  aria-label={i18n.t('next.header.changeStore', { name: store.name })}
                  onClick={() => setPicking(true)}
                  className="-ms-2 flex h-11 min-w-0 items-center gap-1 rounded-lg px-2 text-base font-semibold active:bg-[var(--c-surface-2)]"
                >
                  <span className="truncate">{store.name}</span>
                  <IconChevronRight size={16} className="flex-none rotate-90" />
                </button>
              ) : (
                <span data-testid="next-store" className="truncate text-base font-semibold">
                  {store.name}
                </span>
              )}
            </>
          ) : (
            <h1 data-testid="next-title" className="truncate text-base font-semibold">
              {props.title}
            </h1>
          )}
          {props.dateText ? (
            <span data-testid="next-date" className="flex-none text-sm text-[var(--c-fg-muted)]">
              {props.dateText}
            </span>
          ) : null}
        </div>
        {notSent > 0 ? (
          <button
            type="button"
            data-testid="next-unsynced"
            data-held={unsynced.held > 0 ? '' : undefined}
            aria-label={i18n.t(
              unsynced.held > 0 ? 'next.header.notSentHeld' : 'next.header.notSent',
              { n: notSent },
            )}
            onClick={props.onOpenUnsynced}
            className={
              ROUND +
              ' gap-1 px-2 text-sm font-semibold ' +
              (unsynced.held > 0 ? 'text-[var(--c-danger-ink)]' : 'text-[var(--c-warning-fg)]')
            }
          >
            <svg
              width={18}
              height={18}
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden
            >
              <path d="M20 12a8 8 0 1 1-2.3-5.6" />
              <path d="M20 4v5h-5" />
            </svg>
            <span aria-hidden>{notSent}</span>
          </button>
        ) : null}
        <button
          type="button"
          data-testid="next-avatar"
          aria-label={i18n.t('next.header.me')}
          onClick={props.onOpenMe}
          className={ROUND}
        >
          <Avatar name={props.person.name} src={props.person.avatarUrl} size={32} />
        </button>
      </div>
      {canPick ? (
        <Sheet
          open={picking}
          onOpenChange={setPicking}
          title={i18n.t('next.header.pickStore')}
          disableAutoFocus
        >
          <ul data-testid="next-store-list" className="pb-2">
            {stores.map((s) => (
              <li key={s.id}>
                <button
                  type="button"
                  data-testid={`next-store-${s.id}`}
                  aria-current={s.id === store.id ? 'true' : undefined}
                  onClick={() => {
                    setPicking(false);
                    if (s.id !== store.id) props.onPickStore(s.id);
                  }}
                  className="flex min-h-12 w-full items-center justify-between gap-3 px-4 text-start text-base active:bg-[var(--c-surface-2)]"
                >
                  <span className="min-w-0 truncate">{s.name}</span>
                  {s.id === store.id ? (
                    <IconCheck size={20} className="flex-none text-[var(--c-action)]" />
                  ) : null}
                </button>
              </li>
            ))}
          </ul>
        </Sheet>
      ) : null}
    </header>
  );
}

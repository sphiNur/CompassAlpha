/**
 * The bottom bar of the new interface (P2-03): up to five items, each
 * with its word, the same place on every screen. Which items a person
 * has is access.ts. Nothing slides sideways between them.
 */
import type { ComponentType, SVGProps } from 'react';
import {
  IconActivity,
  IconAdmin,
  IconApprove,
  IconConfirm,
  IconHistory,
  IconMore,
  IconOrder,
  IconPeople,
  IconRun,
  IconSettlement,
} from '@compass/ui';
import type { CatalogKey } from '@compass/i18n';
import { useWords } from '../kit/words';
import type { BarItem, BarKey } from './access';
import type { NextRoute } from './routes';
import { badgeText, type Badges } from './todos';

type Icon = ComponentType<SVGProps<SVGSVGElement> & { size?: number }>;

export const BAR_LOOK: { [K in BarKey]: { Icon: Icon; label: CatalogKey } } = {
  today: { Icon: IconActivity, label: 'next.bar.today' },
  order: { Icon: IconOrder, label: 'next.bar.order' },
  approve: { Icon: IconApprove, label: 'next.bar.approve' },
  buy: { Icon: IconRun, label: 'next.bar.buy' },
  receive: { Icon: IconConfirm, label: 'next.bar.receive' },
  buyHistory: { Icon: IconHistory, label: 'next.bar.buyHistory' },
  reports: { Icon: IconSettlement, label: 'next.bar.reports' },
  admin: { Icon: IconAdmin, label: 'next.bar.admin' },
  more: { Icon: IconMore, label: 'next.bar.more' },
  me: { Icon: IconPeople, label: 'next.bar.me' },
};

export interface BottomBarProps {
  items: readonly BarItem[];
  /** The item the screen belongs to; null when it belongs to none. */
  active: BarKey | null;
  /** How many things wait behind an item (P2-05); none is no number. */
  badges?: Badges;
  onGo(route: NextRoute): void;
}

export function BottomBar({ items, active, badges, onGo }: BottomBarProps) {
  const i18n = useWords();
  return (
    <nav
      data-testid="next-bar"
      aria-label={i18n.t('next.bar.aria')}
      className="flex-none border-t border-[var(--c-divider)] bg-[var(--c-bg)]"
      style={{
        paddingBottom: 'var(--app-safe-bottom, 0px)',
        paddingLeft: 'var(--app-safe-left, 0px)',
        paddingRight: 'var(--app-safe-right, 0px)',
      }}
    >
      <ul className="flex">
        {items.map(({ key, route }) => {
          const { Icon, label } = BAR_LOOK[key];
          const current = key === active;
          const waiting = badges?.[key] ?? 0;
          const name = i18n.t(label);
          return (
            <li key={key} className="min-w-0 flex-1">
              <button
                type="button"
                data-testid={`next-bar-${key}`}
                aria-current={current ? 'page' : undefined}
                aria-label={
                  waiting > 0 ? `${name}, ${i18n.t('next.waiting', { n: waiting })}` : undefined
                }
                onClick={() => onGo(route)}
                className={
                  'flex h-dock w-full flex-col items-center justify-center gap-0.5 px-1 ' +
                  (current
                    ? 'font-semibold text-[var(--c-action)]'
                    : 'text-[var(--c-fg-muted)] active:text-[var(--c-fg)]')
                }
              >
                <span className="relative flex">
                  <Icon size={24} />
                  {waiting > 0 ? (
                    <span
                      aria-hidden
                      data-testid={`next-bar-badge-${key}`}
                      className="absolute -end-3 -top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[var(--c-action)] px-1 text-bar font-semibold tabular-nums text-[var(--c-action-fg)]"
                    >
                      {badgeText(waiting)}
                    </span>
                  ) : null}
                </span>
                <span className="next-bar-label max-w-full truncate text-bar">{name}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

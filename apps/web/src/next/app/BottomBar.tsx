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
import { useI18n } from '../../hooks/useI18n';
import type { BarItem, BarKey } from './access';
import type { NextRoute } from './routes';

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
  onGo(route: NextRoute): void;
}

export function BottomBar({ items, active, onGo }: BottomBarProps) {
  const i18n = useI18n();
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
          return (
            <li key={key} className="min-w-0 flex-1">
              <button
                type="button"
                data-testid={`next-bar-${key}`}
                aria-current={current ? 'page' : undefined}
                onClick={() => onGo(route)}
                className={
                  'flex h-14 w-full flex-col items-center justify-center gap-0.5 px-1 ' +
                  (current
                    ? 'font-semibold text-[var(--c-action)]'
                    : 'text-[var(--c-fg-muted)] active:text-[var(--c-fg)]')
                }
              >
                <Icon size={24} />
                <span className="next-bar-label max-w-full truncate text-[13px] leading-4">
                  {i18n.t(label)}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

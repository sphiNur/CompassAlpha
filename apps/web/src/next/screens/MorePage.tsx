/**
 * More (P2-03): the pages the bottom bar has no room for, then Me.
 */
import { IconChevronRight } from '@compass/ui';
import { useI18n } from '../../hooks/useI18n';
import type { BarItem } from '../app/access';
import { BAR_LOOK } from '../app/BottomBar';
import type { NextRoute } from '../app/routes';

export function MorePage({ items, onGo }: { items: readonly BarItem[]; onGo(r: NextRoute): void }) {
  const i18n = useI18n();
  return (
    <ul data-testid="next-more-list" className="py-2">
      {items.map(({ key, route }) => {
        const { Icon, label } = BAR_LOOK[key];
        return (
          <li key={key}>
            <button
              type="button"
              data-testid={`next-more-${key}`}
              onClick={() => onGo(route)}
              className="flex min-h-14 w-full items-center gap-3 px-4 text-start text-base active:bg-[var(--c-surface-2)]"
            >
              <Icon size={24} className="flex-none text-[var(--c-fg-muted)]" />
              <span className="min-w-0 flex-1 truncate">{i18n.t(label)}</span>
              <IconChevronRight size={18} className="flex-none text-[var(--c-fg-muted)]" />
            </button>
          </li>
        );
      })}
    </ul>
  );
}

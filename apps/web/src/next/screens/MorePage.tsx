/**
 * More (P2-03): the pages the bottom bar has no room for, then Me.
 */
import { IconChevronRight } from '@compass/ui';
import type { BarItem } from '../app/access';
import { BAR_LOOK } from '../app/BottomBar';
import type { NextRoute } from '../app/routes';
import { Row, useWords } from '../kit';

export function MorePage({ items, onGo }: { items: readonly BarItem[]; onGo(r: NextRoute): void }) {
  const words = useWords();
  return (
    <ul data-testid="next-more-list" className="py-2">
      {items.map(({ key, route }) => {
        const { Icon, label } = BAR_LOOK[key];
        return (
          <li key={key}>
            <Row
              testId={`next-more-${key}`}
              start={<Icon size={24} className="text-[var(--c-fg-muted)]" />}
              title={words.t(label)}
              end={<IconChevronRight size={18} className="text-[var(--c-fg-muted)]" />}
              onClick={() => onGo(route)}
            />
          </li>
        );
      })}
    </ul>
  );
}

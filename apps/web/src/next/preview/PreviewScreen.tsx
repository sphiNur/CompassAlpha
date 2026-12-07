/**
 * One screen as it will look (roadmap P2-04): the frame of the new
 * interface around an order list of made-up products, to judge on a
 * phone how many rows fit and whether the sizes read well.
 */
import { useState } from 'react';
import type { BarItem } from '../app/access';
import { Frame } from '../app/Frame';
import { headerDate } from '../app/headerDate';
import { Button, Flag, Money, QtyStepper, Row, qtyText, useWords } from '../kit';
import type { Samples } from './samples';

const STORE = '00000000-0000-4000-8000-000000000001';
const BAR: BarItem[] = [
  { key: 'today', route: { name: 'today' } },
  { key: 'order', route: { name: 'order', storeId: STORE } },
  { key: 'receive', route: { name: 'receive', storeId: STORE } },
  { key: 'more', route: { name: 'more' } },
];

export function PreviewScreen({ s, day }: { s: Samples; day: string }) {
  const words = useWords();
  const [qty, setQty] = useState(() => s.products.map((p) => p.qty));
  const chosen = qty.filter((n) => n > 0).length;
  // Whole cents, as every total is added.
  const totalCents = s.products.reduce(
    (sum, p, i) => sum + Math.round(qty[i]! * 1000) * Math.round(Number(p.price) * 100),
    0,
  );
  const total = String(Math.round(totalCents / 1000) / 100);
  const q = (value: string | number) => qtyText(words.locale, value) ?? '';

  return (
    <Frame
      screenKey="preview"
      title={words.t('next.bar.order')}
      store={{ id: STORE, name: s.store }}
      stores={[
        { id: STORE, name: s.store },
        { id: 'b', name: 'Hotel' },
      ]}
      dateText={headerDate(day, words.locale)}
      unsynced={{ waiting: 2, held: 0 }}
      person={{ name: 'Aziza Karimova', avatarUrl: null }}
      onBack={null}
      onPickStore={() => {}}
      onOpenUnsynced={() => {}}
      onOpenMe={() => {}}
      topInset="var(--app-safe-top, 0px)"
      bar={BAR}
      badges={{ today: 2, receive: 1 }}
      activeBar="order"
      onGo={() => {}}
    >
      <ul data-testid="preview-order-list">
        {s.products.map((p, i) => (
          <li key={p.name}>
            <Row
              title={p.name}
              detail={s.lastLabel(q(p.last), p.unit)}
              flags={i === 5 ? <Flag tone="warn">{s.priceChanged}</Flag> : undefined}
              end={
                <QtyStepper
                  label={p.name}
                  value={qty[i]!}
                  step={p.step}
                  unit={p.unit}
                  onChange={(next) => setQty((all) => all.map((v, j) => (j === i ? next : v)))}
                />
              }
            />
          </li>
        ))}
      </ul>
      <div className="sticky bottom-0 flex flex-col gap-2 border-t border-[var(--c-divider)] bg-[var(--c-bg)] px-page py-2">
        <div className="flex items-baseline justify-between">
          <span className="text-body text-[var(--c-fg-muted)]">{s.total}</span>
          <Money amount={total} unit={s.currency} size="hero" />
        </div>
        <Button size="action" block disabled={chosen === 0}>
          {s.submit(chosen)}
        </Button>
      </div>
    </Frame>
  );
}

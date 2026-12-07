/**
 * Each change this phone has not been able to send, for the list on the
 * Me page (roadmap P2-05; the queue and what "held" means are P2-08's).
 */
import { useMemo } from 'react';
import { useOfflineQueue } from '../../hooks/useOfflineQueue';
import { useProductName } from '../../hooks/useI18n';
import { actionKeyOf } from '../../lib/offlineDrop';
import { trpc } from '../../lib/trpc';
import { clockText, headerDate, localDay } from '../app/headerDate';
import { moneyText, qtyText } from '../kit/number';
import { useWords } from '../kit/words';

export interface UnsentChange {
  id: number;
  /** What was done: "Record purchase". */
  action: string;
  /** What it was about, from what was typed: "Rice 4 × 12,000". Null when it names nothing. */
  what: string | null;
  /** When it was made, on this phone's clock. */
  when: string;
  /** No longer tried on its own. */
  held: boolean;
}

export interface UnsentChanges {
  changes: UnsentChange[];
  retry(): Promise<void>;
  discard(): Promise<unknown>;
}

const text = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : undefined);

export function useUnsentChanges(): UnsentChanges {
  const words = useWords();
  const queue = useOfflineQueue();
  const productName = useProductName();
  // The catalogue the order and buying pages read, where it is on the phone.
  const skus = trpc.catalog.skus.useQuery({ includeArchived: true }, { enabled: false }).data;

  const changes = useMemo(() => {
    const today = localDay(Date.now());
    return queue.pendingEntries.map((entry): UnsentChange => {
      const input = (entry.input ?? {}) as Record<string, unknown>;
      const sku = text(input.skuId) ? skus?.find((s) => s.id === input.skuId) : undefined;
      const name = (sku && productName(sku)) || text(input.label);
      const qty = qtyText(
        words.locale,
        text(input.actualQty) ?? text(input.qty) ?? text(input.receivedQty),
      );
      const price = moneyText(words.locale, text(input.unitPrice));
      const amount = qty ? (price ? `${qty} × ${price}` : qty) : undefined;
      const what = [name, amount].filter(Boolean).join(' ') || null;
      const day = localDay(entry.enqueuedAt);
      const clock = clockText(entry.enqueuedAt);
      return {
        id: entry.clientSeq,
        action: words.t(actionKeyOf(entry.procedure) ?? 'next.sync.orderChange'),
        what,
        when: day === today ? clock : `${headerDate(day, words.locale)} ${clock}`,
        held: !!entry.held,
      };
    });
  }, [queue.pendingEntries, skus, productName, words]);

  return { changes, retry: queue.retryHeld, discard: queue.discardHeld };
}

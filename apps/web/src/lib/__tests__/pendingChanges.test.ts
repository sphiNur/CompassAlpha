import { describe, expect, test } from 'bun:test';
import { pendingChangeCount, pendingChangeCounts } from '../pendingChanges';

describe('pendingChangeCount', () => {
  test('taps on one product count once; different products and targets count apart', () => {
    const e = (clientSeq: number, procedure: string, input: unknown) => ({ clientSeq, procedure, input });
    expect(
      pendingChangeCount([
        e(1, 'order.adjustItem', { storeId: 'ck', skuId: 'lamb', delta: '0.5' }),
        e(2, 'order.adjustItem', { storeId: 'ck', skuId: 'lamb', delta: '0.5' }),
        e(3, 'order.adjustItem', { storeId: 'ck', skuId: 'tomato', delta: '1' }),
        e(4, 'order.setSessionExtras', { sessionId: 's1', extras: [] }),
        e(5, 'misc', {}),
        e(6, 'misc', null),
      ]),
    ).toBe(5);
    expect(pendingChangeCount([])).toBe(0);
  });
});

// P2-08 (2026-12): the changes still on their way, apart from those that
// could not be sent.
describe('pendingChangeCounts', () => {
  const tap = (clientSeq: number, skuId: string, held?: boolean) => ({
    clientSeq,
    procedure: 'order.adjustItem',
    input: { storeId: 'st', skuId },
    ...(held ? { held } : {}),
  });

  test('nothing held: all of them are waiting', () => {
    expect(pendingChangeCounts([tap(1, 'rice'), tap(2, 'onion')])).toEqual({ waiting: 2, held: 0 });
  });

  test('counts held changes apart, once per thing changed', () => {
    expect(
      pendingChangeCounts([tap(1, 'rice', true), tap(2, 'rice', true), tap(3, 'onion')]),
    ).toEqual({ waiting: 1, held: 1 });
  });

  test('nothing queued', () => {
    expect(pendingChangeCounts([])).toEqual({ waiting: 0, held: 0 });
  });
});

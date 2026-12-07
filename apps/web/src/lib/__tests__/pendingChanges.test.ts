import { describe, expect, test } from 'bun:test';
import {
  UNSENT_FOR_LONG_MS,
  longWait,
  pendingChangeCount,
  pendingChangeCounts,
} from '../pendingChanges';

describe('pendingChangeCount', () => {
  test('taps on one product count once; different products and targets count apart', () => {
    const e = (clientSeq: number, procedure: string, input: unknown) => ({
      clientSeq,
      procedure,
      input,
    });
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

// 2026-12: a change that has waited long says for how long.
describe('longWait', () => {
  const NOW = 1_800_000_000_000;
  const MIN = 60_000;
  const queued = (minutesAgo: number, held?: boolean) => ({
    enqueuedAt: NOW - minutesAgo * MIN,
    ...(held ? { held } : {}),
  });

  test('nothing queued, or nothing queued for long: no word about it', () => {
    expect(longWait([], NOW)).toBeNull();
    expect(longWait([queued(1), queued(4)], NOW)).toBeNull();
    expect(longWait([{ enqueuedAt: NOW - UNSENT_FOR_LONG_MS + 1 }], NOW)).toBeNull();
  });

  test('the oldest change decides, in whole minutes', () => {
    expect(longWait([{ enqueuedAt: NOW - UNSENT_FOR_LONG_MS }], NOW)).toEqual({
      unit: 'minutes',
      value: 5,
    });
    expect(longWait([queued(2), queued(37.9), queued(12)], NOW)).toEqual({
      unit: 'minutes',
      value: 37,
    });
    expect(longWait([queued(59.9)], NOW)).toEqual({ unit: 'minutes', value: 59 });
  });

  test('from an hour on, in whole hours', () => {
    expect(longWait([queued(60)], NOW)).toEqual({ unit: 'hours', value: 1 });
    expect(longWait([queued(261)], NOW)).toEqual({ unit: 'hours', value: 4 });
  });

  test('a held change is not on its way: it does not count', () => {
    expect(longWait([queued(90, true), queued(3)], NOW)).toBeNull();
    expect(longWait([queued(90, true), queued(8)], NOW)).toEqual({ unit: 'minutes', value: 8 });
  });

  test('a clock set back since the change was queued says nothing', () => {
    expect(longWait([{ enqueuedAt: NOW + 30 * MIN }], NOW)).toBeNull();
  });
});

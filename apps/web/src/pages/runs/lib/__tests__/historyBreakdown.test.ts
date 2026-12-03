import { describe, expect, test } from 'bun:test';
import {
  historyBreakdownOf,
  historyHeadline,
  linePaymentOf,
  orderedDiff,
  visibleHistoryRows,
  type HistoryDetail,
  type HistoryItem,
  type HistorySplit,
  type HistoryStoreMoney,
} from '../historyBreakdown';

const item = (skuId: string, over: Partial<HistoryItem> = {}) =>
  ({
    skuId,
    status: 'purchased',
    purchasedQty: '3',
    unitPrice: '100',
    paymentMethod: 'cash',
    amount: '300',
    cashAmount: '300',
    transferAmount: '0',
    ...over,
  }) as HistoryItem;

/** Apples at 100 a piece. */
const split = (skuId: string, storeId: string, qty: string, over: Partial<HistorySplit> = {}) =>
  ({ skuId, storeId, qty, amount: `${qty}00`, ...over }) as HistorySplit;

const storeMoney = (storeId: string, total: string, over: Partial<HistoryStoreMoney> = {}) =>
  ({
    storeId,
    total,
    itemsTotal: total,
    expensesTotal: '0',
    cash: total,
    transfer: '0',
    itemCount: 1,
    expenseCount: 0,
    ...over,
  }) satisfies HistoryStoreMoney;

/** Two stores: A took 2 apples, B 1 apple and asked for the pears nobody had. */
const detail = {
  items: [
    item('apple'),
    item('pear', {
      status: 'unavailable',
      purchasedQty: null,
      amount: null,
      cashAmount: null,
      transferAmount: null,
    }),
  ],
  splits: [
    split('apple', 'A', '2', { confirmStatus: 'short', confirmReceivedQty: '1' }),
    split('apple', 'B', '1'),
  ],
  perStoreDemand: [
    { storeId: 'A', skuId: 'apple', qty: '2' },
    { storeId: 'B', skuId: 'apple', qty: '1' },
    { storeId: 'B', skuId: 'pear', qty: '4' },
  ],
  expenses: [],
  money: {
    total: '350',
    itemsTotal: '300',
    expensesTotal: '50',
    cash: '250',
    transfer: '100',
    byStore: [storeMoney('A', '200'), storeMoney('B', '150', { expensesTotal: '50' })],
  },
} as unknown as HistoryDetail;

describe('history detail breakdown', () => {
  test('the whole run lists every item with all its splits, and the run money', () => {
    const breakdown = historyBreakdownOf(detail);
    const rows = visibleHistoryRows(breakdown, null);
    expect(rows.map((r) => [r.item.skuId, r.qty, r.lineTotal, r.perStoreSplits.length])).toEqual([
      ['apple', '3', '300', 2],
      ['pear', null, null, 0],
    ]);
    expect(historyHeadline(breakdown, null, rows)).toEqual({
      total: '350',
      cash: '250',
      transfer: '100',
      itemsTotal: '300',
      expensesTotal: '50',
      storeCount: 2,
      purchasedCount: 1,
      unavailableCount: 1,
      receivingIssueCount: 1,
    });
  });

  test('one store lists its own split and what it asked for that nobody had', () => {
    const breakdown = historyBreakdownOf(detail);
    const forB = visibleHistoryRows(breakdown, 'B');
    expect(forB.map((r) => [r.item.skuId, r.qty, r.lineTotal])).toEqual([
      ['apple', '1', '100'],
      ['pear', '4', null],
    ]);
    expect(historyHeadline(breakdown, 'B', forB)).toMatchObject({
      total: '150',
      expensesTotal: '50',
      storeCount: 1,
      purchasedCount: 1,
      unavailableCount: 1,
      receivingIssueCount: 0,
    });
    // A asked for no pears: only its apples, with the problem it reported.
    const forA = visibleHistoryRows(breakdown, 'A');
    expect(forA.map((r) => [r.item.skuId, r.qty])).toEqual([['apple', '2']]);
    expect(historyHeadline(breakdown, 'A', forA).receivingIssueCount).toBe(1);
  });

  test('a line says how it was paid: by its store in one store, by the money across stores', () => {
    const apple = item('apple', { paymentMethod: 'cash' });
    expect(
      linePaymentOf(apple, [split('apple', 'A', '1', { paymentMethod: 'transfer' })], true),
    ).toBe('transfer');
    expect(linePaymentOf(apple, [], true)).toBe('cash');
    expect(
      linePaymentOf(item('apple', { cashAmount: '100', transferAmount: '200' }), [], false),
    ).toBe('both');
    // 2026-10-25: the money wins over the item's own method.
    expect(
      linePaymentOf(
        item('apple', { paymentMethod: 'transfer', cashAmount: '300', transferAmount: '0' }),
        [],
        false,
      ),
    ).toBe('cash');
    // Nothing paid: the item's method.
    expect(
      linePaymentOf(
        item('apple', { paymentMethod: 'transfer', cashAmount: null, transferAmount: null }),
        [],
        false,
      ),
    ).toBe('transfer');
  });
});

describe('what was ordered, next to what was bought', () => {
  /** Beef: 5 ordered (A 3, B 2), 10.3 bought. Salt: added by the purchaser. Rice: as ordered. */
  const run = {
    ...detail,
    items: [
      item('beef', { plannedQty: '5', orderedQty: '5', purchasedQty: '10.3' }),
      // As the server stores it: the plan of an added row is what was first bought.
      item('salt', {
        plannedQty: '1',
        orderedQty: null,
        purchasedQty: '1',
        addedByPurchaser: true,
      }),
      item('rice', { plannedQty: '4.000', orderedQty: '4.000', purchasedQty: '4' }),
      item('pear', {
        status: 'unavailable',
        plannedQty: '4',
        orderedQty: '4',
        purchasedQty: null,
        amount: null,
      }),
    ],
    splits: [
      split('beef', 'A', '8.3'),
      split('beef', 'B', '2'),
      split('salt', 'A', '1'),
      split('rice', 'A', '4'),
    ],
    perStoreDemand: [
      { storeId: 'A', skuId: 'beef', qty: '3' },
      { storeId: 'B', skuId: 'beef', qty: '2' },
      { storeId: 'A', skuId: 'rice', qty: '4' },
      { storeId: 'B', skuId: 'pear', qty: '4' },
    ],
  } as unknown as HistoryDetail;

  test('the whole run compares with the order of all its stores', () => {
    const rows = visibleHistoryRows(historyBreakdownOf(run), null);
    expect(rows.map((r) => [r.item.skuId, r.orderedQty, orderedDiff(r)])).toEqual([
      ['beef', '5', 'differs'],
      ['salt', null, 'unordered'],
      ['rice', '4.000', 'same'],
      // Not bought: nothing to compare.
      ['pear', '4', null],
    ]);
  });

  test('a row the purchaser added is not ordered, whatever was bought of it later', () => {
    // Added at 1, then bought again at 3: the plan still says 1.
    const added = {
      ...run,
      items: [
        item('salt', {
          plannedQty: '1',
          orderedQty: null,
          purchasedQty: '3',
          addedByPurchaser: true,
        }),
      ],
    } as unknown as HistoryDetail;
    const [row] = visibleHistoryRows(historyBreakdownOf(added), null);
    expect([row?.orderedQty, row && orderedDiff(row)]).toEqual([null, 'unordered']);
  });

  test('goods a store-limited reader’s stores did not ask for are not ordered either', () => {
    // For that reader the server puts the bought quantity in plannedQty.
    const limited = {
      ...run,
      items: [item('salt', { plannedQty: '1', orderedQty: null, purchasedQty: '1' })],
    } as unknown as HistoryDetail;
    const [row] = visibleHistoryRows(historyBreakdownOf(limited), null);
    expect([row?.orderedQty, row && orderedDiff(row)]).toEqual([null, 'unordered']);
  });

  test('an answer saved before the server said what was ordered reads the plan', () => {
    const saved = {
      ...run,
      items: [
        item('beef', { plannedQty: '5', purchasedQty: '10.3' }),
        item('salt', { plannedQty: '1', purchasedQty: '3', addedByPurchaser: true }),
      ],
    } as unknown as HistoryDetail;
    expect(
      visibleHistoryRows(historyBreakdownOf(saved), null).map((r) => [
        r.item.skuId,
        r.orderedQty,
        orderedDiff(r),
      ]),
    ).toEqual([
      ['beef', '5', 'differs'],
      ['salt', null, 'unordered'],
    ]);
  });

  test('one store compares its part with its own order', () => {
    const breakdown = historyBreakdownOf(run);
    expect(
      visibleHistoryRows(breakdown, 'A').map((r) => [
        r.item.skuId,
        r.qty,
        r.orderedQty,
        orderedDiff(r),
      ]),
    ).toEqual([
      ['beef', '8.3', '3', 'differs'],
      ['salt', '1', null, 'unordered'],
      ['rice', '4', '4', 'same'],
    ]);
    expect(
      visibleHistoryRows(breakdown, 'B').map((r) => [
        r.item.skuId,
        r.qty,
        r.orderedQty,
        orderedDiff(r),
      ]),
    ).toEqual([
      ['beef', '2', '2', 'same'],
      ['pear', '4', '4', null],
    ]);
  });
});

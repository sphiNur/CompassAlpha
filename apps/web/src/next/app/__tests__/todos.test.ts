import { describe, expect, it } from 'bun:test';
import type { Todo } from '@compass/contracts/home';
import type { BarItem, BarKey } from '../access';
import { canOpen, type Who } from '../access';
import { parsePath, pathOf } from '../routes';
import { badgeText, badgesFor, routeOfTodo } from '../todos';

const A = '3f2b8c1e-9a4d-4e7f-b6a5-0c1d2e3f4a5b';
const B = '11111111-2222-4333-8444-555555555555';
const RUN = '9d1c2b3a-4e5f-4a6b-8c7d-0e1f2a3b4c5d';

const TODOS: Todo[] = [
  {
    kind: 'approve',
    storeId: A,
    storeName: 'A',
    date: '2026-12-07',
    orders: 2,
    lines: 9,
    estimate: null,
  },
  {
    kind: 'approve',
    storeId: B,
    storeName: 'B',
    date: '2026-12-07',
    orders: 1,
    lines: 4,
    estimate: '10.00',
  },
  { kind: 'receive', storeId: A, storeName: 'A', runId: RUN, runDate: '2026-12-06', lines: 3 },
  { kind: 'purchase', runId: RUN, runDate: '2026-12-06', status: 'delivering' },
  { kind: 'buy', orders: 3, stores: 2, estimate: null },
  { kind: 'dayclose', storeId: A, storeName: 'A', date: '2026-12-07' },
  { kind: 'enroll', storeId: A, storeName: 'A', date: '2026-12-07', people: 2 },
];

const bar = (...keys: BarKey[]): BarItem[] =>
  keys.map((key) => ({ key, route: { name: 'today' } }));

describe('routeOfTodo', () => {
  it('every thing opens a screen that has an address', () => {
    for (const todo of TODOS) {
      const route = routeOfTodo(todo);
      const path = pathOf(route);
      const [pathname, search = ''] = path.split('?');
      expect(parsePath(pathname!, search ? `?${search}` : '')).toEqual(route);
    }
  });

  it('opens the store and the day of the thing', () => {
    expect(routeOfTodo(TODOS[0]!)).toEqual({
      name: 'approveStore',
      storeId: A,
      date: '2026-12-07',
    });
    expect(routeOfTodo(TODOS[2]!)).toEqual({ name: 'receive', storeId: A, runId: RUN });
    expect(routeOfTodo(TODOS[3]!)).toEqual({ name: 'buyRun', runId: RUN });
    expect(routeOfTodo(TODOS[5]!)).toEqual({ name: 'dayclose', storeId: A, date: '2026-12-07' });
  });

  it('a person who is sent a thing may open its screen', () => {
    // The lead of an organisation: every permission, everywhere.
    const lead: Who = {
      permissions: [
        'org.admin',
        'order.approve',
        'delivery.confirm',
        'run.purchase',
        'settlement.record',
        'attendance.manage',
      ],
      stores: [{ id: A }, { id: B }],
    };
    for (const todo of TODOS) expect(canOpen(lead, routeOfTodo(todo))).toBe(true);
  });
});

describe('badgesFor', () => {
  it('counts a thing on the item that leads to it', () => {
    // The lead: review and buying have their items; the rest is on Today.
    expect(badgesFor(bar('today', 'approve', 'buy', 'reports', 'admin'), TODOS)).toEqual({
      approve: 2,
      buy: 2,
      today: 3,
    });
  });

  it('without that item, on Today', () => {
    // A store manager: no Review item.
    expect(badgesFor(bar('today', 'order', 'receive', 'more'), TODOS)).toEqual({
      receive: 1,
      today: 6,
    });
  });

  it('without Today, on More; without both, nowhere', () => {
    expect(badgesFor(bar('order', 'receive', 'more'), TODOS)).toEqual({ receive: 1, more: 6 });
    expect(badgesFor(bar('buy', 'buyHistory', 'me'), TODOS)).toEqual({ buy: 2 });
    expect(badgesFor(bar('order', 'receive', 'me'), [TODOS[5]!])).toEqual({});
  });

  it('nothing waiting is no number at all', () => {
    expect(badgesFor(bar('today', 'approve'), [])).toEqual({});
  });

  it('writes at most two digits', () => {
    expect(badgeText(7)).toBe('7');
    expect(badgeText(99)).toBe('99');
    expect(badgeText(100)).toBe('99+');
  });
});

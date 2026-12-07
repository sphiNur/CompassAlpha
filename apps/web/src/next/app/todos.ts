/**
 * What waits for the person (`home.today`), as the frame shows it
 * (roadmap P2-05): the screen each thing opens, and the numbers on the
 * bottom bar.
 *
 * A number on the bar is how many things wait behind that item, not how
 * many rows of data there are. Each thing is counted once: on the item
 * that leads to it when the bar has it, else on Today, else on More.
 */
import type { Todo } from '@compass/contracts/home';
import type { BarItem, BarKey } from './access';
import type { NextRoute } from './routes';

export function routeOfTodo(todo: Todo): NextRoute {
  switch (todo.kind) {
    case 'approve':
      return { name: 'approveStore', storeId: todo.storeId, date: todo.date };
    case 'receive':
      return { name: 'receive', storeId: todo.storeId, runId: todo.runId };
    case 'purchase':
      return { name: 'buyRun', runId: todo.runId };
    case 'buy':
      return { name: 'buy' };
    case 'dayclose':
      return { name: 'dayclose', storeId: todo.storeId, date: todo.date };
    case 'enroll':
      return { name: 'attendance', storeId: todo.storeId, date: todo.date };
  }
}

/** The bar item that leads to a thing, where there is one for its kind. */
const OWN_ITEM: Partial<Record<Todo['kind'], BarKey>> = {
  approve: 'approve',
  receive: 'receive',
  purchase: 'buy',
  buy: 'buy',
};

export type Badges = Partial<Record<BarKey, number>>;

export function badgesFor(bar: readonly BarItem[], todos: readonly Todo[]): Badges {
  const has = (key: BarKey) => bar.some((item) => item.key === key);
  const out: Badges = {};
  for (const todo of todos) {
    const own = OWN_ITEM[todo.kind];
    const key = own && has(own) ? own : has('today') ? 'today' : has('more') ? 'more' : null;
    if (key) out[key] = (out[key] ?? 0) + 1;
  }
  return out;
}

/** A number as a badge writes it: at most two digits. */
export function badgeText(n: number): string {
  return n > 99 ? '99+' : String(n);
}

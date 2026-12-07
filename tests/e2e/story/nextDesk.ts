/**
 * The night's steps in the new interface (roadmap P2-06).
 *
 * What the new interface has, the person does there: opening it, and
 * reading what waits for them (the numbers on the bar, the Today list).
 * A step whose screen is not built yet is done the way a person in the
 * pilot would do it: they go to where the step belongs, find the screen
 * missing, tap "back to the old version", and do it there. Afterwards an
 * administrator puts them back on the new interface.
 *
 * `NOT_BUILT` lists those steps. When a screen is built, its step moves
 * out of the list and is done here, on the new screen; at the end of the
 * roadmap the list is empty and `classicDesk.ts` is deleted with the
 * present interface.
 */
import { expect, type Page } from '@playwright/test';
import { TODO_ORDER, type TodoKind } from '@compass/contracts/home';
import { classicDesk } from './classicDesk';
import type { Desk } from './night';
import { showInterface, type Seat, type World } from './world';

/** The steps the new interface has no screen for yet, and the roadmap item that builds it. */
export const NOT_BUILT = {
  order: 'P3-02',
  approve: 'P4-07',
  startBuying: 'P5-02',
  buy: 'P5-02',
  deliver: 'P5-03',
  receive: 'P3-04',
  finish: 'P5-04',
  closeDay: 'P6-02',
} as const;

const bar = (page: Page, key: string) => page.getByTestId(`next-bar-${key}`);

/** The numbers on the bar, added up. */
async function onBar(page: Page): Promise<number> {
  const numbers = await page
    .getByTestId('next-bar')
    .locator('[data-testid^="next-bar-badge-"]')
    .evaluateAll((els) => els.map((el) => Number(el.textContent)));
  return numbers.reduce((sum, n) => sum + n, 0);
}

/** The kinds of the rows on Today, in the order they are listed. */
async function onToday(page: Page): Promise<string[]> {
  return page
    .getByTestId('next-today')
    .locator('[data-testid^="next-todo-"]')
    .evaluateAll((els) =>
      els.map((el) => (el.getAttribute('data-testid') ?? '').replace('next-todo-', '')),
    );
}

export function nextDesk(world: World): Desk {
  const classic = classicDesk(world);

  /**
   * A step with no screen yet: the person goes where it belongs (`reach`),
   * finds the screen missing, goes back to the old version and does it
   * there; then they are put back on the new interface.
   */
  async function inTheOldVersion(
    seat: Seat,
    reach: (page: Page) => Promise<void>,
    work: () => Promise<void>,
  ): Promise<void> {
    const { page } = seat;
    await reach(page);
    await expect(page.getByTestId('next-placeholder')).toBeVisible();
    await page.getByTestId('next-back-to-classic').click();
    await expect(page.getByTestId('shell-header')).toBeVisible();
    await work();
    await showInterface(seat.person, 'next');
  }

  const todo = (kind: TodoKind) => async (page: Page) => {
    await bar(page, 'today').click();
    await page.getByTestId(`next-todo-${kind}`).getByTestId('row-open').first().click();
  };
  const item = (key: string) => (page: Page) => bar(page, key).click();

  return {
    async open({ page }) {
      await page.goto('/');
      await expect(page.getByTestId('next-shell')).toBeVisible();
    },

    async expectWaiting({ page }, kinds) {
      const listed = [...kinds].sort((a, b) => TODO_ORDER.indexOf(a) - TODO_ORDER.indexOf(b));
      // Each thing is counted on the bar once.
      await expect
        .poll(() => onBar(page), { message: 'the numbers on the bar' })
        .toBe(kinds.length);
      // And Today, for a person whose bar has it, lists them.
      if ((await bar(page, 'today').count()) === 0) return;
      await bar(page, 'today').click();
      await expect(page.getByTestId('next-today')).toBeVisible();
      await expect.poll(() => onToday(page), { message: 'the rows of Today' }).toEqual(listed);
    },

    order: (seat, lines) => inTheOldVersion(seat, item('order'), () => classic.order(seat, lines)),
    approve: (seat) => inTheOldVersion(seat, todo('approve'), () => classic.approve(seat)),
    startBuying: (seat, products) =>
      inTheOldVersion(seat, item('buy'), () => classic.startBuying(seat, products)),
    // The purchaser is in the old version already: buying goes on there.
    buy: (seat, purchase) => classic.buy(seat, purchase),
    // A purchaser has no Today: what waits for them is behind Buy.
    deliver: (seat) => inTheOldVersion(seat, item('buy'), () => classic.deliver(seat)),
    receive: (seat, products) =>
      inTheOldVersion(seat, item('receive'), () => classic.receive(seat, products)),
    finish: (seat, total) => inTheOldVersion(seat, item('buy'), () => classic.finish(seat, total)),
    closeDay: (seat, close) =>
      inTheOldVersion(seat, todo('dayclose'), () => classic.closeDay(seat, close)),
  };
}

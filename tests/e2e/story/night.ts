/**
 * One night of the business, as one script (roadmap P2-06):
 *
 *   the store orders → its manager reviews → the purchaser buys and
 *   delivers → the store receives → the purchase is finished → the
 *   manager closes the day
 *
 * Each step is done by the person whose job it is, on their own phone.
 * The script says who does what and what each person is then told is
 * waiting for them; how a step is done on a screen is the desk's
 * (`classicDesk.ts` for the present interface, `nextDesk.ts` for the new
 * one). The same script is told once in each, and what the two nights
 * left in the database is compared.
 */
import { test, type Browser } from '@playwright/test';
import type { TodoKind } from '@compass/contracts/home';
import { seatFor, type Job, type Seat, type World } from './world';

export interface OrderLine {
  product: string;
  /** Taps on "more": weighed goods step by half a kilo. */
  taps: number;
  /** What the row then says: "2 kg". */
  shows: string;
}

export interface Purchase {
  product: string;
  /** As typed, in thousands: "12" is 12,000. */
  price: string;
  method: 'Cash' | 'Transfer';
}

export interface DayClose {
  cash: string;
  online: string;
}

/** How each step is done in one interface. */
export interface Desk {
  /** The person opens the app. */
  open(seat: Seat): Promise<void>;
  /**
   * What the app tells the person is waiting for them, where this
   * interface says it; the present one has no such list and passes.
   */
  expectWaiting(seat: Seat, kinds: readonly TodoKind[]): Promise<void>;
  order(seat: Seat, lines: readonly OrderLine[]): Promise<void>;
  approve(seat: Seat): Promise<void>;
  startBuying(seat: Seat, products: number): Promise<void>;
  buy(seat: Seat, purchase: Purchase): Promise<void>;
  deliver(seat: Seat): Promise<void>;
  receive(seat: Seat, products: number): Promise<void>;
  finish(seat: Seat, total: string): Promise<void>;
  closeDay(seat: Seat, close: DayClose): Promise<void>;
}

export const ORDER: readonly OrderLine[] = [
  { product: 'Apple', taps: 4, shows: '2 kg' },
  { product: 'Beef', taps: 2, shows: '1 kg' },
];
export const PURCHASES: readonly Purchase[] = [
  { product: 'Apple', price: '12', method: 'Cash' },
  { product: 'Beef', price: '90', method: 'Transfer' },
];
/** 2 kg at 12,000 and 1 kg at 90,000. */
export const TOTAL = '114,000';
export const CLOSE: DayClose = { cash: '500000', online: '250000' };

/** What the night must leave in the database, whichever interface it was told in. */
export const NIGHT_LEFT = {
  orders: [
    { status: 'archived', code: 'APPLE', qty: '2.000' },
    { status: 'archived', code: 'BEEF', qty: '1.000' },
  ],
  runs: [{ status: 'finished', total: '114000.00', cash: '24000.00', transfer: '90000.00' }],
  bought: [
    { code: 'APPLE', status: 'purchased', qty: '2.000', price: '12000.00', paid: 'cash' },
    { code: 'BEEF', status: 'purchased', qty: '1.000', price: '90000.00', paid: 'transfer' },
  ],
  received: [
    { code: 'APPLE', status: 'ok', delivered: true, confirmed: true },
    { code: 'BEEF', status: 'ok', delivered: true, confirmed: true },
  ],
  closes: [{ cash: '500000.00', online: '250000.00', version: 1 }],
};

/**
 * Tells the night in `world` through `desk`. Returns what went wrong on
 * anyone's page along the way (uncaught errors, console errors).
 */
export async function tellTheNight(world: World, desk: Desk, browser: Browser): Promise<string[]> {
  const seats = new Map<Job, Seat>();
  /** The person's phone, with the app open: signed in at their first step. */
  const at = async (job: Job): Promise<Seat> => {
    let seat = seats.get(job);
    if (!seat) {
      seat = await seatFor(browser, world.people[job]);
      seats.set(job, seat);
    }
    await desk.open(seat);
    return seat;
  };
  const step = <T>(name: string, body: () => Promise<T>): Promise<T> => test.step(name, body);

  try {
    await step('before anything: only the daily close waits, for the manager', async () => {
      await desk.expectWaiting(await at('staff'), []);
      await desk.expectWaiting(await at('manager'), ['dayclose']);
    });

    await step('the store orders', async () => {
      await desk.order(await at('staff'), ORDER);
    });

    await step('the manager is told, and reviews the order', async () => {
      const manager = await at('manager');
      await desk.expectWaiting(manager, ['approve', 'dayclose']);
      await desk.approve(manager);
      await desk.expectWaiting(await at('manager'), ['dayclose']);
    });

    await step('the purchaser is told, starts the purchase and buys everything', async () => {
      const purchaser = await at('purchaser');
      await desk.expectWaiting(purchaser, ['buy']);
      await desk.startBuying(purchaser, ORDER.length);
      for (const purchase of PURCHASES) await desk.buy(purchaser, purchase);
    });

    await step('the purchaser delivers to the store', async () => {
      const purchaser = await at('purchaser');
      await desk.expectWaiting(purchaser, ['purchase']);
      await desk.deliver(purchaser);
    });

    await step('the store is told, and receives the goods', async () => {
      await desk.expectWaiting(await at('manager'), ['receive', 'dayclose']);
      const staff = await at('staff');
      await desk.expectWaiting(staff, ['receive']);
      await desk.receive(staff, ORDER.length);
      await desk.expectWaiting(await at('staff'), []);
    });

    await step('the purchaser finishes the purchase', async () => {
      const purchaser = await at('purchaser');
      await desk.expectWaiting(purchaser, ['purchase']);
      await desk.finish(purchaser, TOTAL);
      await desk.expectWaiting(await at('purchaser'), []);
    });

    await step('the manager closes the day', async () => {
      const manager = await at('manager');
      await desk.expectWaiting(manager, ['dayclose']);
      await desk.closeDay(manager, CLOSE);
      await desk.expectWaiting(await at('manager'), []);
    });

    return [...seats.values()].flatMap((seat) => seat.problems);
  } finally {
    for (const seat of seats.values()) await seat.context.close();
  }
}

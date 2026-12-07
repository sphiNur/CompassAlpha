/**
 * `home.today` (roadmap P2-05): what waits for the person who asks, in
 * every store they work in, worked out when asked. Nothing of it is
 * stored: a thing done is gone from the next answer.
 *
 * Types only, no schema: this file is read by the start of the web app.
 */

/**
 * An amount of money in an answer of the new interface: the decimal as
 * text, or null when the reader may not see amounts for the stores it
 * belongs to (or there is nothing to add up). Never 0 for "not shown".
 */
export type Amount = string | null;

/** The states of a purchase that is not over. */
export type OpenRunStatus = 'planned' | 'purchasing' | 'delivering' | 'amending';

export type Todo =
  /** A store's orders of one day wait for review, and no other reviewer holds them. */
  | {
      kind: 'approve';
      storeId: string;
      storeName: string;
      /** The day the orders are for. */
      date: string;
      orders: number;
      /** Different products ordered, over those orders. */
      lines: number;
      /** At the last prices paid. */
      estimate: Amount;
    }
  /** Goods were handed to a store and wait for its signature. */
  | {
      kind: 'receive';
      storeId: string;
      storeName: string;
      runId: string;
      runDate: string;
      lines: number;
    }
  /** A purchase is under way and is this person's to go on with. */
  | { kind: 'purchase'; runId: string; runDate: string; status: OpenRunStatus }
  /** Reviewed orders wait for a purchase to be started. */
  | { kind: 'buy'; orders: number; stores: number; estimate: Amount }
  /** A store's close of the day is not filed yet. */
  | { kind: 'dayclose'; storeId: string; storeName: string; date: string }
  /** People of a store wait to have their face enrolment accepted. */
  | { kind: 'enroll'; storeId: string; storeName: string; date: string; people: number };

export type TodoKind = Todo['kind'];

export interface HomeToday {
  /** When the server worked this out (ISO). */
  at: string;
  /** In the order they are shown. */
  todos: Todo[];
}

/** The order a list of things to do is shown in. */
export const TODO_ORDER: readonly TodoKind[] = [
  'approve',
  'receive',
  'purchase',
  'buy',
  'dayclose',
  'enroll',
];

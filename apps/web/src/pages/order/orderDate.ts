/**
 * The order's business date, as the page sends it (2026-11-11, moved here
 * from hooks/useOfflineQueue.ts with COREWEB2-21).
 */
import { businessDate, dayStartMinutes } from '@compass/contracts/businessDate';
import { orgToday } from '../../lib/calendarDate';

/**
 * What decides a store's day (P2-07, 2026-12): the zone it is read in and
 * the time of day its business day starts. The session carries both for
 * each store; one from an older server has neither, and then the
 * organisation's zone and midnight stand in, which is what that server
 * uses too.
 */
export type StoreDay = { timeZone: string | undefined; startsAt?: string | null };

/** The day settings of one store of the session. */
export function storeDayOf(
  stores: ReadonlyArray<{ id: string; timeZone?: string; dayStartsAt?: string }> | undefined,
  storeId: string | null | undefined,
  orgTimeZone: string | undefined,
): StoreDay {
  const store = storeId ? stores?.find((st) => st.id === storeId) : undefined;
  return { timeZone: store?.timeZone ?? orgTimeZone, startsAt: store?.dayStartsAt };
}

/**
 * Which day it is at the store, by the function the server uses
 * (`businessDate`): before the store's day has started it is still the
 * day before. Without a zone the runtime knows, the phone's calendar
 * stands in, as in lib/calendarDate.
 */
export function storeToday(day: StoreDay, now: Date = new Date()): string {
  if (day.timeZone) {
    try {
      return businessDate(now, day.timeZone, day.startsAt);
    } catch {
      // RangeError: not a zone this runtime knows. Fall through.
    }
  }
  return orgToday(undefined, new Date(now.getTime() - dayStartMinutes(day.startsAt) * 60_000));
}

/**
 * The business date to FREEZE into an offline-queued order write
 * (2026-10-21 audit CA-25). Without it the server resolved "today" at
 * REPLAY time, so a change made offline last night landed in this
 * morning's order. Prefer the date of the session the page is showing
 * (server truth); before any session exists, the store's day as the
 * device reads it (`storeToday`). COREWEB2-21: that was the phone's date,
 * on the assumption that staff phones run in the org's time zone; P2-07:
 * and the calendar's, so a store open past midnight would have frozen a
 * date the server refuses once it has a later start of day.
 */
export function frozenOrderDate(
  cached: { id: string; orderDate: string } | null | undefined,
  day: StoreDay,
  now: Date = new Date(),
): string {
  return cached && cached.id !== 'optimistic' ? cached.orderDate : storeToday(day, now);
}

import { and, eq } from 'drizzle-orm';
import { businessDate, isTimeZone } from '@compass/contracts';
import { schema as s, type DB } from '@compass/db';
import { todayInTz } from '@compass/domain';

/**
 * The time zone a store's business day runs in: its own when it is a real
 * zone, else the organisation's. CLS-7 (2026-10-30): a store saved with an
 * unknown zone made every business-date read for it fail (no daily close,
 * no sales list); input is validated now, and rows saved before still work.
 */
export function storeTimeZone(storeZone: string | null | undefined, orgZone: string): string {
  return storeZone && isTimeZone(storeZone) ? storeZone : orgZone;
}

/** What decides a store's day: its zone and when its business day starts. */
export type StoreDaySettings = {
  timezone: string | null;
  businessDayStartsAt?: string | null;
};

/**
 * Which day it is at a store, as YYYY-MM-DD (roadmap P2-07, 2026-12): the
 * date in the store's zone (the organisation's when it has none), and the
 * day before until the store's business day has started. With the default
 * start, midnight, that is the calendar date, as before.
 *
 * Orders, the daily close, its reminder in the bar and the sales list all
 * ask this one function. The order router used the organisation's zone
 * (`orgToday`) while the daily close used the store's: the same for a
 * store without a zone of its own, a day apart around midnight for one
 * that has it.
 */
export function storeToday(
  store: StoreDaySettings,
  orgZone: string,
  now: Date = new Date(),
): string {
  return businessDate(now, storeTimeZone(store.timezone, orgZone), store.businessDayStartsAt);
}

/**
 * `storeToday` for a caller that holds only the store's id. A store the
 * organisation does not have gets the organisation's date: the caller's
 * own checks refuse it; this only names a day.
 */
export async function loadStoreToday(
  tx: DB,
  session: { orgId: string; orgTimezone: string },
  storeId: string,
  now: Date = new Date(),
): Promise<string> {
  const [store] = await tx
    .select({
      timezone: s.stores.timezone,
      businessDayStartsAt: s.stores.businessDayStartsAt,
    })
    .from(s.stores)
    .where(and(eq(s.stores.id, storeId), eq(s.stores.orgId, session.orgId)))
    .limit(1);
  return storeToday(store ?? { timezone: null }, session.orgTimezone, now);
}

/**
 * Today as YYYY-MM-DD in the caller's organisation's time zone (the session
 * carries it, from organizations.timezone); UTC without a session. D.1
 * (M3.39, 2026-05-20): it was UTC's date, so in Tashkent (UTC+5) an order
 * or a run made before 05:00 landed on the day before. Review RUNAPI-13
 * (2026-11-12): the order and run routers each had a copy.
 */
// A run is the organisation's, not a store's: its day, and the dashboard's
// week, stay this calendar day.
export function orgToday(session: { orgTimezone: string } | null): string {
  return todayInTz(session?.orgTimezone ?? 'UTC');
}

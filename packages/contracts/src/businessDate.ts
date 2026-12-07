/**
 * Which day it is at a store (roadmap P2-07, 2026-12).
 *
 * A restaurant open past midnight is still in yesterday's business day at
 * 01:00: the order placed then, the sale rung up and the daily close all
 * belong to the evening that has not ended. Each store has the time its
 * business day starts (`inventory.stores.business_day_starts_at`); before
 * that time of day, the business date is the calendar day before.
 *
 * The default start is 00:00, and then the business date is the calendar
 * date, as it was before this function existed.
 *
 * Shared by the API and the web so both name the same day: the web freezes
 * a date into a write made offline, and the server refuses one that is not
 * the store's day (order.errors.staleOfflineEdit / deviceDateAhead).
 *
 * Pure, zod-free and without imports: safe in any bundle.
 */

/** The start of a business day that changes nothing: midnight. */
export const DEFAULT_DAY_START = '00:00';

const DAY_START_RE = /^([01]\d|2[0-3]):([0-5]\d)(?::[0-5]\d(?:\.\d+)?)?$/;

/**
 * The latest start a store may have. A start in the afternoon would make
 * the morning belong to the day before, which no shop means; the column
 * has the same limit.
 */
export const DAY_START_LATEST = '12:00';

/**
 * Minutes after midnight at which the business day starts. Accepts what
 * the database returns for a `time` column ("05:00:00") and what a person
 * writes ("05:00"). Nothing, or something that is not a time of day, is
 * midnight: a store must not lose its day to a bad setting.
 */
export function dayStartMinutes(startsAt: string | null | undefined): number {
  const m = startsAt ? DAY_START_RE.exec(startsAt) : null;
  return m ? Number(m[1]) * 60 + Number(m[2]) : 0;
}

/** The start as "HH:MM", whatever form it came in. */
export function dayStartClock(startsAt: string | null | undefined): string {
  const minutes = dayStartMinutes(startsAt);
  const hh = String(Math.floor(minutes / 60)).padStart(2, '0');
  const mm = String(minutes % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

/** A start a store may be given: a time of day from 00:00 to 12:00. */
export function isDayStart(value: string): boolean {
  return DAY_START_RE.test(value) && dayStartMinutes(value) <= dayStartMinutes(DAY_START_LATEST);
}

const wallClockFormats = new Map<string, Intl.DateTimeFormat>();
function wallClockFormat(timeZone: string): Intl.DateTimeFormat {
  let format = wallClockFormats.get(timeZone);
  if (!format) {
    // Throws RangeError for a zone the runtime does not know.
    format = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
    });
    wallClockFormats.set(timeZone, format);
  }
  return format;
}

/**
 * The business date (`YYYY-MM-DD`) at `now` for a store in `timeZone`
 * whose business day starts at `startsAt`.
 *
 * Read off the zone's own clock, not by moving the instant back: on a day
 * the clocks change, "before 05:00" still means what the wall clock shows.
 *
 * Throws RangeError for a time zone the runtime does not know, as
 * Intl.DateTimeFormat does; callers hold a validated zone.
 */
export function businessDate(
  now: Date,
  timeZone: string,
  startsAt: string | null | undefined = DEFAULT_DAY_START,
): string {
  const parts = wallClockFormat(timeZone).formatToParts(now);
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((p) => p.type === type)?.value);
  const beforeStart = get('hour') * 60 + get('minute') < dayStartMinutes(startsAt);
  // Day 0 of a month is the last day of the month before.
  const day = new Date(Date.UTC(get('year'), get('month') - 1, get('day') - (beforeStart ? 1 : 0)));
  return day.toISOString().slice(0, 10);
}

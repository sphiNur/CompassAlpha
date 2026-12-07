import { describe, expect, it } from 'bun:test';
import { frozenOrderDate, storeDayOf, storeToday, type StoreDay } from '../orderDate';

const tashkent = { timeZone: 'Asia/Tashkent' };

describe('frozenOrderDate (CA-25)', () => {
  // 2026-10-20 20:30 UTC: already 21 Oct 01:30 in Tashkent.
  const now = new Date('2026-10-20T20:30:00Z');

  it("uses the shown session's order date when there is a real session", () => {
    expect(frozenOrderDate({ id: 'sess-1', orderDate: '2026-10-20' }, tashkent, now)).toBe(
      '2026-10-20',
    );
  });

  it("falls back to today on the store's calendar before a session exists (COREWEB2-21)", () => {
    expect(frozenOrderDate(null, tashkent, now)).toBe('2026-10-21');
    expect(frozenOrderDate(undefined, tashkent, now)).toBe('2026-10-21');
    // A phone in another zone does not move the store's day.
    expect(frozenOrderDate(null, tashkent, now)).not.toBe(
      frozenOrderDate(null, { timeZone: 'America/New_York' }, now),
    );
    // The optimistic placeholder's date is not server truth.
    expect(frozenOrderDate({ id: 'optimistic', orderDate: '2026-10-22' }, tashkent, now)).toBe(
      '2026-10-21',
    );
  });

  it("uses the phone's calendar when the session names no zone", () => {
    const local = new Date(2026, 9, 21, 23, 59); // local 2026-10-21 23:59
    expect(frozenOrderDate(null, { timeZone: undefined }, local)).toBe('2026-10-21');
  });
});

describe("the store's day on the device (P2-07)", () => {
  // 21 Oct 01:30 in Tashkent.
  const afterMidnight = new Date('2026-10-20T20:30:00Z');
  const lateStore = { timeZone: 'Asia/Tashkent', startsAt: '05:00' };

  it('with the default start it is the calendar day, as before', () => {
    expect(storeToday(tashkent, afterMidnight)).toBe('2026-10-21');
    expect(storeToday({ ...tashkent, startsAt: '00:00' }, afterMidnight)).toBe('2026-10-21');
    expect(storeToday({ ...tashkent, startsAt: null }, afterMidnight)).toBe('2026-10-21');
  });

  it('before a later start of day it is still the day before', () => {
    expect(storeToday(lateStore, afterMidnight)).toBe('2026-10-20');
    expect(frozenOrderDate(null, lateStore, afterMidnight)).toBe('2026-10-20');
    // 05:00 in Tashkent: the new day.
    expect(storeToday(lateStore, new Date('2026-10-21T00:00:00Z'))).toBe('2026-10-21');
  });

  it("without a zone, the phone's clock is read against the start of day", () => {
    expect(
      storeToday({ timeZone: undefined, startsAt: '05:00' }, new Date(2026, 9, 21, 1, 30)),
    ).toBe('2026-10-20');
    expect(
      storeToday({ timeZone: undefined, startsAt: '05:00' }, new Date(2026, 9, 21, 5, 0)),
    ).toBe('2026-10-21');
    // A zone the runtime does not know reads the same way.
    expect(
      storeToday({ timeZone: 'Mars/Olympus', startsAt: '05:00' }, new Date(2026, 9, 21, 1, 30)),
    ).toBe('2026-10-20');
  });

  it("reads a store's settings from the session, else the organisation's zone", () => {
    const stores = [
      { id: 'a', timeZone: 'Asia/Tashkent', dayStartsAt: '05:00' },
      { id: 'old-server' },
    ];
    expect(storeDayOf(stores, 'a', 'UTC')).toEqual({
      timeZone: 'Asia/Tashkent',
      startsAt: '05:00',
    });
    expect(storeDayOf(stores, 'old-server', 'UTC')).toEqual({
      timeZone: 'UTC',
      startsAt: undefined,
    });
    expect(storeDayOf(stores, null, 'UTC')).toEqual({ timeZone: 'UTC', startsAt: undefined });
    expect(storeDayOf(undefined, 'a', undefined)).toEqual({
      timeZone: undefined,
      startsAt: undefined,
    });
  });
});

/**
 * The server refuses a write that would start a draft on a day that is
 * not the store's (order.errors.staleOfflineEdit / deviceDateAhead). The
 * date the device froze and the server's "today" come from the same
 * function, so they agree at any hour; a write replayed after the store's
 * day has ended is still refused.
 */
describe('the frozen date against the server check (P2-07)', () => {
  const lateStore: StoreDay = { timeZone: 'Asia/Tashkent', startsAt: '05:00' };
  const serverToday = (now: Date, day: StoreDay = lateStore) => storeToday(day, now);
  /** The server's check (frozenDateProblem in packages/domain, tested there). */
  const frozenDateProblem = (date: string | undefined, today: string) =>
    date === undefined ? null : date < today ? 'past' : date > today ? 'ahead' : null;

  it('a write made after midnight, sent at once, is the day the server names', () => {
    const now = new Date('2026-10-20T20:30:00Z'); // 01:30
    expect(frozenDateProblem(frozenOrderDate(null, lateStore, now), serverToday(now))).toBeNull();
  });

  it('made at 01:30 offline and replayed at 04:59: still the same day', () => {
    const made = new Date('2026-10-20T20:30:00Z');
    const replayed = new Date('2026-10-20T23:59:00Z');
    expect(
      frozenDateProblem(frozenOrderDate(null, lateStore, made), serverToday(replayed)),
    ).toBeNull();
  });

  it('replayed after the day has started again: refused as past', () => {
    const made = new Date('2026-10-20T20:30:00Z');
    const replayed = new Date('2026-10-21T00:00:00Z'); // 05:00
    expect(frozenDateProblem(frozenOrderDate(null, lateStore, made), serverToday(replayed))).toBe(
      'past',
    );
  });

  it('a device that reads the calendar day where the store starts later is ahead', () => {
    // What an older bundle sends: the calendar date, 21 Oct, at 01:30.
    const now = new Date('2026-10-20T20:30:00Z');
    expect(frozenDateProblem(frozenOrderDate(null, tashkent, now), serverToday(now))).toBe('ahead');
  });

  it('with the default start, midnight is the boundary on both sides', () => {
    const before = new Date('2026-10-20T18:59:00Z'); // 23:59
    const after = new Date('2026-10-20T19:00:00Z'); // 00:00
    expect(
      frozenDateProblem(frozenOrderDate(null, tashkent, before), serverToday(before, tashkent)),
    ).toBeNull();
    expect(
      frozenDateProblem(frozenOrderDate(null, tashkent, before), serverToday(after, tashkent)),
    ).toBe('past');
  });

  it('no date sent: the server names the day', () => {
    expect(frozenDateProblem(undefined, '2026-10-21')).toBeNull();
  });
});

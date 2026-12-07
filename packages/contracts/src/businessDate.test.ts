import { describe, expect, test } from 'bun:test';
import {
  DEFAULT_DAY_START,
  businessDate,
  dayStartClock,
  dayStartMinutes,
  isDayStart,
} from './businessDate';

const at = (iso: string) => new Date(iso);
const TASHKENT = 'Asia/Tashkent'; // UTC+5, no clock changes

describe('businessDate', () => {
  test('with the default start it is the calendar date of the zone', () => {
    // 23:59 and 00:00 in Tashkent.
    expect(businessDate(at('2026-12-06T18:59:00Z'), TASHKENT)).toBe('2026-12-06');
    expect(businessDate(at('2026-12-06T19:00:00Z'), TASHKENT)).toBe('2026-12-07');
    expect(businessDate(at('2026-12-06T19:00:00Z'), TASHKENT, DEFAULT_DAY_START)).toBe(
      '2026-12-07',
    );
    expect(businessDate(at('2026-12-06T19:00:00Z'), TASHKENT, null)).toBe('2026-12-07');
    expect(businessDate(at('2026-12-06T19:00:00Z'), TASHKENT, undefined)).toBe('2026-12-07');
  });

  test('the zone decides the day, not UTC', () => {
    const instant = at('2026-12-06T21:30:00Z');
    expect(businessDate(instant, 'UTC')).toBe('2026-12-06');
    expect(businessDate(instant, TASHKENT)).toBe('2026-12-07');
    expect(businessDate(instant, 'America/Los_Angeles')).toBe('2026-12-06');
  });

  test('before the start of the business day it is still the day before', () => {
    // A store whose day starts at 05:00.
    expect(businessDate(at('2026-12-06T18:59:00Z'), TASHKENT, '05:00')).toBe('2026-12-06'); // 23:59
    expect(businessDate(at('2026-12-06T19:00:00Z'), TASHKENT, '05:00')).toBe('2026-12-06'); // 00:00
    expect(businessDate(at('2026-12-06T23:59:00Z'), TASHKENT, '05:00')).toBe('2026-12-06'); // 04:59
    expect(businessDate(at('2026-12-07T00:00:00Z'), TASHKENT, '05:00')).toBe('2026-12-07'); // 05:00
  });

  test('reads the form the database returns for a time column', () => {
    expect(businessDate(at('2026-12-06T23:59:00Z'), TASHKENT, '05:00:00')).toBe('2026-12-06');
    expect(businessDate(at('2026-12-07T00:00:00Z'), TASHKENT, '05:00:00')).toBe('2026-12-07');
    expect(businessDate(at('2026-12-06T19:10:00Z'), TASHKENT, '00:30:00')).toBe('2026-12-06');
  });

  test('goes back across a month and a year', () => {
    expect(businessDate(at('2026-02-28T20:00:00Z'), TASHKENT, '03:00')).toBe('2026-02-28'); // 1 Mar 01:00
    expect(businessDate(at('2026-12-31T20:00:00Z'), TASHKENT, '03:00')).toBe('2026-12-31'); // 1 Jan 01:00
    expect(businessDate(at('2028-02-29T20:00:00Z'), TASHKENT, '03:00')).toBe('2028-02-29'); // leap day
  });

  test('on a day the clocks change, the wall clock decides', () => {
    // Berlin, 29 Mar 2026: 02:00 becomes 03:00. 01:30 is before a 03:00
    // start; 03:10 (ten minutes of real time after 01:59) is not.
    expect(businessDate(at('2026-03-29T00:30:00Z'), 'Europe/Berlin', '03:00')).toBe('2026-03-28');
    expect(businessDate(at('2026-03-29T01:10:00Z'), 'Europe/Berlin', '03:00')).toBe('2026-03-29');
    // 25 Oct 2026: 02:30 happens twice; both are before 03:00.
    expect(businessDate(at('2026-10-25T00:30:00Z'), 'Europe/Berlin', '03:00')).toBe('2026-10-24');
    expect(businessDate(at('2026-10-25T01:30:00Z'), 'Europe/Berlin', '03:00')).toBe('2026-10-24');
    expect(businessDate(at('2026-10-25T02:00:00Z'), 'Europe/Berlin', '03:00')).toBe('2026-10-25');
  });

  test('a start that is not a time of day is midnight', () => {
    for (const bad of ['', '5', '25:00', '05:60', 'noon', '5:00']) {
      expect(businessDate(at('2026-12-06T19:00:00Z'), TASHKENT, bad)).toBe('2026-12-07');
    }
  });

  test('an unknown zone throws, as Intl does', () => {
    expect(() => businessDate(new Date(), 'Mars/Olympus')).toThrow(RangeError);
  });
});

describe('the start of the day', () => {
  test('minutes after midnight', () => {
    expect(dayStartMinutes('00:00')).toBe(0);
    expect(dayStartMinutes('05:30')).toBe(330);
    expect(dayStartMinutes('05:30:00')).toBe(330);
    expect(dayStartMinutes('05:30:00.000')).toBe(330);
    expect(dayStartMinutes(null)).toBe(0);
    expect(dayStartMinutes(undefined)).toBe(0);
    expect(dayStartMinutes('soon')).toBe(0);
  });

  test('as HH:MM', () => {
    expect(dayStartClock('05:30:00')).toBe('05:30');
    expect(dayStartClock('00:00:00')).toBe('00:00');
    expect(dayStartClock(null)).toBe('00:00');
  });

  test('a store may start its day from 00:00 to 12:00', () => {
    expect(isDayStart('00:00')).toBe(true);
    expect(isDayStart('05:00')).toBe(true);
    expect(isDayStart('12:00')).toBe(true);
    expect(isDayStart('12:01')).toBe(false);
    expect(isDayStart('18:00')).toBe(false);
    expect(isDayStart('5:00')).toBe(false);
    expect(isDayStart('')).toBe(false);
  });
});

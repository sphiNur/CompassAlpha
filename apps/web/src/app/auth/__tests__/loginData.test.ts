import { describe, expect, test } from 'bun:test';
import { TELEGRAM_INIT_DATA_MAX_AGE_SEC } from '@compass/contracts/limits';
import { INVALID_LOGIN_DATA, loginDataExpired, loginDataMadeAt, reopenAdvice } from '../loginData';

const NOW = Date.parse('2026-12-03T12:00:00Z');
const DAY = TELEGRAM_INIT_DATA_MAX_AGE_SEC * 1000;
/** Sign-in data made `ageMs` before NOW. */
const madeAgo = (ageMs: number) =>
  `query_id=AAE&user=%7B%22id%22%3A1%7D&auth_date=${Math.floor((NOW - ageMs) / 1000)}&hash=abc`;

describe('loginDataMadeAt', () => {
  test('reads auth_date', () => {
    expect(loginDataMadeAt('auth_date=1796299200&hash=x')).toBe(1_796_299_200_000);
  });

  test('null when it is missing or not a number', () => {
    expect(loginDataMadeAt('')).toBeNull();
    expect(loginDataMadeAt('hash=x')).toBeNull();
    expect(loginDataMadeAt('auth_date=soon')).toBeNull();
    expect(loginDataMadeAt('auth_date=-5')).toBeNull();
  });
});

describe('loginDataExpired', () => {
  test('older than the server accepts', () => {
    expect(loginDataExpired(madeAgo(DAY + 60_000), NOW)).toBe(true);
    expect(loginDataExpired(madeAgo(3 * DAY), NOW)).toBe(true);
  });

  test('up to a day old is not', () => {
    expect(loginDataExpired(madeAgo(0), NOW)).toBe(false);
    expect(loginDataExpired(madeAgo(DAY - 60_000), NOW)).toBe(false);
  });

  test('data without a date is not called expired', () => {
    expect(loginDataExpired('hash=x', NOW)).toBe(false);
  });
});

describe('reopenAdvice', () => {
  const refused = { inTelegram: true, errorKey: INVALID_LOGIN_DATA, now: NOW };

  test('refused, and too old here as well: close and reopen is the only way', () => {
    expect(reopenAdvice({ ...refused, initData: madeAgo(2 * DAY) })).toBe('reopen');
  });

  test('refused, though it does not look old here: close first, signing in again stays', () => {
    expect(reopenAdvice({ ...refused, initData: madeAgo(60_000) })).toBe('reopenOrRetry');
    expect(reopenAdvice({ ...refused, initData: 'hash=x' })).toBe('reopenOrRetry');
  });

  test('the server decides: old data that was not refused changes nothing', () => {
    expect(
      reopenAdvice({ inTelegram: true, errorKey: null, initData: madeAgo(2 * DAY), now: NOW }),
    ).toBeNull();
  });

  test('another failure keeps the screen as it was', () => {
    expect(
      reopenAdvice({
        inTelegram: true,
        errorKey: 'auth.errors.signInFailed',
        initData: madeAgo(2 * DAY),
        now: NOW,
      }),
    ).toBeNull();
  });

  test('outside Telegram there is nothing to close', () => {
    expect(reopenAdvice({ ...refused, inTelegram: false, initData: '' })).toBeNull();
  });
});

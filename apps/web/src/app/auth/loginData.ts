/**
 * Telegram's sign-in data (`initData`) is made when the Mini App is opened
 * and the server accepts it for TELEGRAM_INIT_DATA_MAX_AGE_SEC from then
 * on. A Mini App left open past that could not sign in again: the automatic
 * sign-in and the "Sign in" button both send the same stale data, and the
 * screen asked to reopen the app without a way to close it.
 *
 * Pure; tests in __tests__/loginData.test.ts.
 */
import { TELEGRAM_INIT_DATA_MAX_AGE_SEC } from '@compass/contracts/limits';

/** The server's answer to sign-in data it does not accept. */
export const INVALID_LOGIN_DATA = 'auth.errors.invalidInitData';

/** When the sign-in data was made (ms), or null when it does not say. */
export function loginDataMadeAt(initData: string): number | null {
  const raw = new URLSearchParams(initData).get('auth_date');
  if (raw === null || !/^\d+$/.test(raw)) return null;
  return Number(raw) * 1000;
}

/** By this device's clock, the sign-in data is older than the server accepts. */
export function loginDataExpired(initData: string, now: number): boolean {
  const madeAt = loginDataMadeAt(initData);
  return madeAt !== null && now - madeAt > TELEGRAM_INIT_DATA_MAX_AGE_SEC * 1000;
}

/**
 * What the sign-in screen offers after a failed Telegram sign-in:
 *   - 'reopen'        — the server refused the sign-in data and this device
 *                       agrees it is too old: only closing and opening the
 *                       app again gets new data, so that is the one button;
 *   - 'reopenOrRetry' — the server refused it, and the data does not look
 *                       old here (a wrong clock, a changed bot): closing is
 *                       offered first, signing in again stays possible;
 *   - null            — anything else: the screen as it was.
 *
 * The server decides, not this device's clock: a phone set a day ahead
 * still signs in as long as the server takes its data.
 */
export function reopenAdvice(input: {
  inTelegram: boolean;
  errorKey: string | null;
  initData: string;
  now: number;
}): 'reopen' | 'reopenOrRetry' | null {
  if (!input.inTelegram || input.errorKey !== INVALID_LOGIN_DATA) return null;
  return loginDataExpired(input.initData, input.now) ? 'reopen' : 'reopenOrRetry';
}

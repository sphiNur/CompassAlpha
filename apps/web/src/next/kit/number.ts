/**
 * How the new interface writes a number (roadmap P2-04, owner's decision
 * 6, 2026-12): grouped and pointed the way the language of the interface
 * does it, which is also how its input fields read what is typed.
 *
 *   zh, en   12,350,000.5
 *   ru, uz   12 350 000,5   (a narrow no-break space)
 *
 * The present interface writes every number the English way
 * (lib/format.ts) and is left as it is. Screens do not call these: they
 * draw <Money> and <Qty>.
 *
 * Digits are handled as text and whole cents, never as floats.
 */
import { toCents } from '@compass/contracts/money';
import type { Locale } from '@compass/i18n';

const MARKS: Record<Locale, { group: string; point: string }> = {
  zh: { group: ',', point: '.' },
  en: { group: ',', point: '.' },
  ru: { group: ' ', point: ',' },
  uz: { group: ' ', point: ',' },
};

function grouped(whole: string, group: string): string {
  return whole.replace(/\B(?=(\d{3})+(?!\d))/g, group);
}

function written(locale: Locale, negative: boolean, whole: string, fraction: string): string {
  const { group, point } = MARKS[locale];
  const body = grouped(whole, group) + (fraction ? point + fraction : '');
  // "-0" is 0.
  return negative && /[1-9]/.test(whole + fraction) ? `-${body}` : body;
}

/** A plain decimal as its parts; null for anything else (empty, text, 1e21). */
function decimalParts(
  value: string | number | null | undefined,
): { negative: boolean; whole: string; fraction: string } | null {
  if (value === null || value === undefined) return null;
  const text = typeof value === 'number' ? String(value) : value.trim();
  const m = /^(-?)(\d+)(?:\.(\d+))?$/.exec(text);
  if (!m) return null;
  return { negative: m[1] === '-', whole: m[2]!.replace(/^0+(?=\d)/, ''), fraction: m[3] ?? '' };
}

/**
 * An amount of money: whole when it is whole, else with both minor
 * digits. Null when there is nothing to show (no value, or the reader
 * may not see amounts and the server sent none).
 */
export function moneyText(
  locale: Locale,
  amount: string | number | null | undefined,
): string | null {
  if (decimalParts(amount) === null) return null;
  let cents: bigint;
  try {
    cents = toCents(amount as string | number);
  } catch {
    return null;
  }
  const negative = cents < 0n;
  const abs = negative ? -cents : cents;
  const minor = (abs % 100n).toString().padStart(2, '0');
  return written(locale, negative, (abs / 100n).toString(), minor === '00' ? '' : minor);
}

/** A quantity: up to three decimals, rounded half up, without trailing zeros. */
export function qtyText(locale: Locale, qty: string | number | null | undefined): string | null {
  const parts = decimalParts(qty);
  if (!parts) return null;
  let thousandths = BigInt(parts.whole) * 1000n + BigInt(parts.fraction.padEnd(3, '0').slice(0, 3));
  if ((parts.fraction[3] ?? '0') >= '5') thousandths += 1n;
  const fraction = (thousandths % 1000n).toString().padStart(3, '0').replace(/0+$/, '');
  return written(locale, parts.negative, (thousandths / 1000n).toString(), fraction);
}

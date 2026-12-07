/**
 * The day in the first line of the new interface (P2-03): the business
 * day of the store in view, with its weekday, in the UI language:
 * "12月3日周四", "Thu, Dec 3", "чт, 3 дек.", "Pay, 3-dek".
 */
import type { Locale } from '@compass/i18n';

// Uzbek by hand, always: not every runtime has its names (lib/dateFormat.ts).
const UZ_DAYS = ['Yak', 'Dush', 'Sesh', 'Chor', 'Pay', 'Jum', 'Shan'];
const UZ_MONTHS = [
  'yan',
  'fev',
  'mar',
  'apr',
  'may',
  'iyn',
  'iyl',
  'avg',
  'sen',
  'okt',
  'noy',
  'dek',
];

/** `day` is a business date, "2026-12-03"; anything else gives "". */
export function headerDate(day: string, locale: Locale): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  if (!m) return '';
  // The parts are the date: noon UTC keeps it the same day in any zone.
  const at = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12));
  if (Number.isNaN(at.getTime())) return '';
  if (locale === 'uz') {
    return `${UZ_DAYS[at.getUTCDay()]}, ${at.getUTCDate()}-${UZ_MONTHS[at.getUTCMonth()]}`;
  }
  return new Intl.DateTimeFormat(locale, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(at);
}

/** A moment of this device's day as a clock reads it: "21:40". */
export function clockText(at: number | Date): string {
  const d = new Date(at);
  const two = (n: number) => String(n).padStart(2, '0');
  return `${two(d.getHours())}:${two(d.getMinutes())}`;
}

/** The day a moment falls on, on this device: "2026-12-07". */
export function localDay(at: number | Date): string {
  const d = new Date(at);
  const two = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
}

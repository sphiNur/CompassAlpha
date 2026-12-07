import { describe, expect, it } from 'bun:test';
import { headerDate } from '../headerDate';

describe('headerDate', () => {
  it('the day with its weekday, in each language', () => {
    // 2026-12-03 is a Thursday.
    expect(headerDate('2026-12-03', 'en')).toBe('Thu, Dec 3');
    expect(headerDate('2026-12-03', 'zh')).toBe('12月3日周四');
    expect(headerDate('2026-12-03', 'ru')).toMatch(/^чт, 3 дек/);
    expect(headerDate('2026-12-03', 'uz')).toBe('Pay, 3-dek');
  });

  it('is the stored day wherever the device is', () => {
    expect(headerDate('2026-01-01', 'en')).toBe('Thu, Jan 1');
    expect(headerDate('2026-12-31', 'uz')).toBe('Pay, 31-dek');
  });

  it('gives nothing for what is not a day', () => {
    expect(headerDate('', 'en')).toBe('');
    expect(headerDate('3 Dec', 'en')).toBe('');
  });
});

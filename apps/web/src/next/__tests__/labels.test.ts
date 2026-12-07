/**
 * The words of the new interface fit where they are drawn (roadmap
 * P2-04, design 06 §6): a label of the bottom bar is one line of ten
 * characters at most in every language, so that five of them fit a
 * phone 360 px wide at the bar's size without being cut.
 */
import { describe, expect, it } from 'bun:test';
import { loadCatalog, type Locale } from '@compass/i18n';

const BAR_LABEL_MAX = 10;

describe('the words of the new interface', () => {
  it(`a label of the bottom bar is ${BAR_LABEL_MAX} characters at most`, async () => {
    const long: string[] = [];
    for (const locale of ['en', 'zh', 'ru', 'uz'] satisfies Locale[]) {
      for (const [key, value] of Object.entries(await loadCatalog(locale))) {
        if (!key.startsWith('next.bar.') || key === 'next.bar.aria') continue;
        if ([...value].length > BAR_LABEL_MAX) long.push(`${locale} ${key}: ${value}`);
      }
    }
    expect(long).toEqual([]);
  });
});

import { describe, expect, test } from 'bun:test';
import { isReleaseName, nextReleaseName, releaseDay } from '../lib/releaseName';

describe('release names', () => {
  test('the day is Tashkent’s', () => {
    // 20:30 UTC on the 7th is 01:30 on the 8th in Tashkent (UTC+5).
    expect(releaseDay(new Date('2026-12-07T20:30:00Z'))).toBe('2026.12.08');
    expect(releaseDay(new Date('2026-12-07T18:59:00Z'))).toBe('2026.12.07');
  });

  test('the first release of a day is 1, the next ones count up', () => {
    expect(nextReleaseName('2026.12.08', [])).toBe('2026.12.08-1');
    expect(nextReleaseName('2026.12.08', ['2026.12.07-3'])).toBe('2026.12.08-1');
    expect(nextReleaseName('2026.12.08', ['2026.12.08-1'])).toBe('2026.12.08-2');
    expect(nextReleaseName('2026.12.08', ['2026.12.08-9'])).toBe('2026.12.08-10');
  });

  test('a tag of the day counts too: after a rollback no name is used twice', () => {
    // 08-2 was deployed, then rolled back to 08-1: the next one is 08-3.
    expect(nextReleaseName('2026.12.08', ['2026.12.08-1', 'v2026.12.08-1', 'v2026.12.08-2'])).toBe(
      '2026.12.08-3',
    );
  });

  test('a live release without a name counts as another day’s', () => {
    expect(nextReleaseName('2026.12.08', ['dev', '', null, undefined])).toBe('2026.12.08-1');
  });

  test('only the date-and-number form is a name', () => {
    expect(isReleaseName('2026.12.08-1')).toBe(true);
    expect(isReleaseName('afeb6d835bc8')).toBe(false);
    expect(isReleaseName('2026.12.08')).toBe(false);
  });
});

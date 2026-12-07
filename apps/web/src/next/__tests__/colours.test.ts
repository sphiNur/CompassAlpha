/**
 * The colours of the new interface can be read (roadmap P2-04, design 06
 * §4): every pair of text and ground its components draw has a contrast
 * of 4.5 at least, in each of the four themes the app has.
 *
 * The pairs are listed here; a colour used in `next/` that is in no pair
 * fails the first test, so a new one is checked before it is drawn.
 */
import { describe, expect, it } from 'bun:test';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { contrast, themeOf } from '@compass/ui/testing/tokenCss';

const NEXT = join(import.meta.dir, '..');

const THEMES = {
  light: themeOf({ 'data-theme': 'native' }),
  dark: themeOf({ 'data-theme': 'dark' }),
  'dark (system)': themeOf({ 'data-theme': 'native', 'data-color-scheme': 'dark' }),
  apple: themeOf({ 'data-theme': 'apple' }),
};

const GROUNDS = ['--c-bg', '--c-surface', '--c-surface-2'];
/** Text and signs, each on every ground a screen has. */
const ON_GROUNDS = ['--c-fg', '--c-fg-muted', '--c-action', '--c-danger', '--c-warning-fg'];
/** Text on a ground of its own: a flag, the offline line, the main button. */
const OWN: Array<[fg: string, bg: string]> = [
  ['--c-warn-ink', '--c-warn-bg'],
  ['--c-danger-ink', '--c-danger-bg'],
  ['--c-action-fg', '--c-action'],
];
/** Lines, not text: a field's and a key's border must be seen (3), a divider is decoration. */
const BORDERS = ['--c-field-border'];
const DECORATION = ['--c-divider'];

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) return name === '__tests__' ? [] : files(full);
    return /\.tsx?$/.test(name) ? [full] : [];
  });
}

describe('the colours of the new interface', () => {
  it('every colour it draws with is in a checked pair', () => {
    const used = new Set(
      files(NEXT).flatMap((f) =>
        [...readFileSync(f, 'utf8').matchAll(/var\((--c-[a-z0-9-]+)/g)].map((m) => m[1]!),
      ),
    );
    const checked = new Set([...GROUNDS, ...ON_GROUNDS, ...OWN.flat(), ...BORDERS, ...DECORATION]);
    expect([...used].filter((token) => !checked.has(token)).sort()).toEqual([]);
  });

  for (const [name, theme] of Object.entries(THEMES)) {
    it(`${name}: text reads on every ground (4.5)`, () => {
      const low = [
        ...ON_GROUNDS.flatMap((fg) => GROUNDS.map((bg) => [fg, bg] as [string, string])),
        ...OWN,
      ]
        .map(([fg, bg]) => ({ pair: `${fg} on ${bg}`, ratio: contrast(theme, fg, bg) }))
        .filter((p) => p.ratio < 4.5)
        .map((p) => `${p.pair}: ${p.ratio.toFixed(2)}`);
      expect(low).toEqual([]);
    });

    it(`${name}: a key's border is seen (3)`, () => {
      for (const border of BORDERS) {
        for (const bg of ['--c-bg', '--c-surface']) {
          expect(contrast(theme, border, bg)).toBeGreaterThanOrEqual(3);
        }
      }
    });
  }
});

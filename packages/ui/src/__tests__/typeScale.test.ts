/**
 * Review UI-15 (2026-11-10): the type scale lives with the components
 * (tailwind.preset.js), and tailwind-merge's list in cn.ts agrees with it.
 * Review UI-34 (2026-11-12): tokens.css keeps no --text-* copy of it.
 */
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import preset, {
  FONT_SIZE_SCALE,
  NEXT_FONT_SIZE_SCALE,
  NEXT_SPACING,
} from '../../tailwind.preset.js';
import { cn } from '../cn';

const names = Object.keys(FONT_SIZE_SCALE);
const css = readFileSync(join(import.meta.dir, '..', 'tokens.css'), 'utf8');

describe('type scale (UI-15)', () => {
  test('the preset adds the scale to the theme', () => {
    expect(preset.theme.extend.fontSize).toEqual({ ...FONT_SIZE_SCALE, ...NEXT_FONT_SIZE_SCALE });
    expect(names).toContain('old-body');
  });

  test('cn knows every size: a later size replaces an earlier one, a colour does not', () => {
    for (const name of names) {
      expect(cn('text-old-tiny', `text-${name}`)).toBe(`text-${name}`);
      expect(cn(`text-${name}`, 'text-white')).toBe(`text-${name} text-white`);
    }
  });

  // Review MWA-10 / MWC-11 (modern-web-guidance: respect-os-text-scale):
  // rem, so the phone's text size reaches them; the same px at a 16px root.
  test('every size is in rem and keeps its px size at the default root', () => {
    const px: Record<string, number> = {
      'old-display': 24,
      'old-h1': 19,
      'old-h2': 15,
      'old-h3': 14,
      'old-body': 13,
      'old-body-sm': 12,
      'old-label': 11,
      'old-meta': 10,
      'old-tiny': 9,
    };
    for (const [name, [size]] of Object.entries(FONT_SIZE_SCALE)) {
      expect({ name, size }).toEqual({ name, size: `${px[name]! / 16}rem` });
    }
  });

  test('tokens.css has no second copy of the sizes to keep in sync', () => {
    expect(css).not.toMatch(/--text-[a-z-]+:/);
  });

  test('tokens.css carries the animations and the scrollbar rule the components use', () => {
    for (const k of ['slideUp', 'slideDown', 'fadeIn', 'fadeOut']) {
      expect(css).toContain(`@keyframes ${k} {`);
    }
    expect(css).toContain('.scrollbar-hide {');
  });
});

// Roadmap P2-04 (2026-12): the scale of the new interface, one step up.
describe('the new interface’s type scale and control sizes', () => {
  const px = (rem: string) => Number(rem.replace('rem', '')) * 16;

  test('the sizes decided for it, in rem', () => {
    const sizes = Object.fromEntries(
      Object.entries(NEXT_FONT_SIZE_SCALE).map(([name, [size]]) => {
        expect(size).toMatch(/^[0-9.]+rem$/);
        return [name, px(size)];
      }),
    );
    expect(sizes).toEqual({
      hero: 22,
      head: 20,
      num: 18,
      title: 17,
      body: 16,
      sub: 14,
      min: 13,
      bar: 12,
    });
  });

  test('nothing but the bottom bar’s labels is under 13 px', () => {
    for (const [name, [size]] of Object.entries(NEXT_FONT_SIZE_SCALE)) {
      if (name !== 'bar') expect(px(size)).toBeGreaterThanOrEqual(13);
    }
  });

  test('its names do not take one of the present scale’s', () => {
    for (const name of Object.keys(NEXT_FONT_SIZE_SCALE)) {
      expect(Object.keys(FONT_SIZE_SCALE)).not.toContain(name);
    }
  });

  test('cn knows them: a later size replaces an earlier one, a colour does not', () => {
    for (const name of Object.keys(NEXT_FONT_SIZE_SCALE)) {
      expect(cn('text-min', `text-${name}`)).toBe(`text-${name}`);
      expect(cn(`text-${name}`, 'text-[var(--c-fg-muted)]')).toBe(
        `text-${name} text-[var(--c-fg-muted)]`,
      );
    }
  });

  test('cn knows the control sizes: a later height or padding replaces an earlier one', () => {
    for (const name of Object.keys(NEXT_SPACING)) {
      expect(cn('h-[var(--control-h)]', `h-${name}`)).toBe(`h-${name}`);
      expect(cn('px-4', `px-${name}`)).toBe(`px-${name}`);
      expect(cn(`min-h-${name}`, 'min-h-0')).toBe('min-h-0');
    }
  });

  test('a control is 44 px at least, a row 56, the market keys 48', () => {
    expect(preset.theme.extend.spacing).toBe(NEXT_SPACING);
    const sizes = Object.fromEntries(Object.entries(NEXT_SPACING).map(([k, v]) => [k, px(v)]));
    expect(sizes).toEqual({ tap: 44, key: 48, action: 52, row: 56, dock: 60, page: 16 });
  });
});

/**
 * Owner, 2026-11-15: no app top bar. The top is room for Telegram's
 * chrome (or the device's safe area in a browser): no store chip, no
 * settings button, no title. 2026-11-16: the page scrolls under it, so it
 * is an inset and a veil, not a strip.
 */
import { afterEach, describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PINNED_BAR_ATTR } from '@compass/ui';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { TopVeil, topInset } from '../shell/TopBar';

const g = globalThis as { window?: unknown };
const before = g.window;

afterEach(() => {
  g.window = before;
});

function inTelegram(yes: boolean) {
  g.window = {
    Telegram: {
      WebApp: { initData: yes ? 'query_id=x&user=%7B%7D&hash=y' : '' },
    },
  };
}

describe('the top of the screen', () => {
  test('inside Telegram: room under its chrome', () => {
    inTelegram(true);
    expect(topInset()).toContain('--app-chrome-reserve');
  });
  test('in a browser: the safe area only', () => {
    inTelegram(false);
    expect(topInset()).toBe('var(--app-safe-top)');
  });
  test('the veil holds nothing and takes no taps', () => {
    const html = renderToStaticMarkup(createElement(TopVeil));
    expect(html).toContain('app-top-veil');
    expect(html).toContain('aria-hidden');
    expect(html).not.toMatch(/<button|<header|Compass/);
  });
  // Owner 2026-12-08: rows that had passed under the order page's category
  // bar showed again above it, so the bar looked afloat over the list.
  test('on a page with a pinned bar the veil is solid, so nothing shows above the bar', () => {
    const css = readFileSync(join(import.meta.dir, '..', '..', 'styles', 'index.css'), 'utf8');
    const at = css.indexOf(`[${PINNED_BAR_ATTR}] .app-top-veil {`);
    expect(at).toBeGreaterThan(-1);
    expect(css.slice(at, css.indexOf('}', at))).toMatch(/background:\s*var\(--c-bg\);/);
    // Not where the bar scrolls away with the page (a short screen).
    const media = css.lastIndexOf('@media', at);
    expect(css.slice(media, at)).toContain('not all and (max-height: 500px)');
  });
});

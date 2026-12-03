/**
 * The floating nav capsule's sizes (owner, 2026-11-14; WALK-03): every
 * item taps as at least 44 px, also while the capsule is shrunk.
 */
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { themeOf } from '@compass/ui/testing/tokenCss';

const light = themeOf({ 'data-theme': 'native' });
// Review MWA-10: --app-nav-h is max(60px, …) so it grows with the text;
// its first term is the size at the default root.
const px = (name: string) => Number.parseFloat((light[name] ?? 'NaN').replace(/^max\(/, ''));
const navSrc = readFileSync(join(import.meta.dir, '..', 'shell', 'BottomNav.tsx'), 'utf8');
const moreSrc = readFileSync(join(import.meta.dir, '..', 'shell', 'MorePage.tsx'), 'utf8');
const appCss = readFileSync(join(import.meta.dir, '..', '..', 'styles', 'index.css'), 'utf8');

describe('WALK-03: the bottom nav taps as 44', () => {
  test('the capsule, full or shrunk, is at least 44 px tall', () => {
    expect(px('--app-nav-h')).toBeGreaterThanOrEqual(44);
  });

  test('the capsule grows with larger text, never below 60 px (MWA-10)', () => {
    expect(light['--app-nav-h']).toBe('max(60px, calc(46px + 0.875rem))');
  });

  test('each item fills the capsule height and is at least 44 px wide', () => {
    const item = /function NavItem[\s\S]*?className=\{\s*'([^']*)'/.exec(navSrc)![1]!;
    expect(item).toContain('min-w-11');
    expect(item).not.toMatch(/\bh-\d|overflow-hidden|\btruncate\b/);
    // The capsule has no vertical padding, so the items are its height.
    const rule = /\.app-nav\s*\{([^}]*)\}/.exec(appCss)![1]!;
    expect(rule).not.toMatch(/padding(-block|-top|-bottom)?\s*:/);
  });

  test('the rows of the More page are at least 44 px tall', () => {
    expect(moreSrc).toMatch(/press flex min-h-12 w-full/);
  });
});

/**
 * 2026-12: on a page with a main button, the button is a line of its own
 * over the capsule, as wide as the dock, with its words on it; the capsule
 * keeps the row under it, every item with its word. (From 2026-11-14 the
 * button was a circle at the end of the capsule's row and only the open
 * item had a word.)
 */
describe('the main button over the nav row', () => {
  const shellSrc = readFileSync(join(import.meta.dir, '..', 'Shell.tsx'), 'utf8');
  const buttonSrc = readFileSync(
    join(import.meta.dir, '..', 'shell', 'PageMainButton.tsx'),
    'utf8',
  );
  const remPx = (name: string) => {
    const m = new RegExp(`${name}: ([\\d.]+)(px|rem)`).exec(appCss)!;
    // eslint-disable-next-line no-restricted-syntax -- CSS lengths, not money
    return Number(m[1]) * (m[2] === 'rem' ? 16 : 1);
  };
  const rule = (selector: string) => {
    const at = appCss.indexOf(`${selector} {`);
    return at < 0 ? '' : appCss.slice(at, appCss.indexOf('}', at));
  };

  test('every item shows its word, with or without the main button', () => {
    expect(appCss).not.toMatch(
      /\[data-main-button\] \.app-dock\[data-nav\] \.app-nav(-item|-label)? \{/,
    );
    expect(rule('  .app-nav')).toMatch(/flex: 1 1 auto;/);
    // Not behind `active ?`: the word is drawn for every item.
    expect(navSrc).not.toMatch(/\{active \? \(\s*<span className="app-nav-label/);
    expect(navSrc).toMatch(/<span className="app-nav-label [^"]*">\{short\}<\/span>/);
    // The items share the capsule evenly.
    expect(rule('  .app-nav-item')).toMatch(/flex: 1 1 0;/);
  });

  test('a word is one line, sized to its item, never under 10px', () => {
    expect(appCss).toMatch(
      /\.app-nav-label \{\s*max-width: 100%;\s*overflow: hidden;\s*white-space: nowrap;\s*text-overflow: ellipsis;/,
    );
    expect(appCss).toMatch(
      /font-size: clamp\(0\.625rem, calc\(100cqi \/ var\(--app-nav-items, 5\) \/ 5\.8\), 0\.75rem\);/,
    );
    expect(navSrc).toMatch(/'--app-nav-items': itemCount,/);
  });

  test('the words fit: ten letters at the smallest size in a 360px phone with five items and a tool', () => {
    const gap = remPx('--app-dock-gap');
    const inset = px('--app-nav-inset-x');
    const tool = 60 + gap; // a page's search or filter at the row's end
    const item = (360 - 2 * inset - tool - 2 * 4) / 5;
    // 10 letters of the bar's face at 10px measure under 5.2px each.
    expect(item).toBeGreaterThanOrEqual(10 * 5.2);
  });

  test('narrower than 50px an item, only the open item keeps its word, whole', () => {
    for (const [items, width] of [
      [3, 149],
      [4, 199],
      [5, 249],
      [6, 299],
    ] as const) {
      const at = appCss.indexOf(`@container app-nav (max-width: ${width}px)`);
      expect(at).toBeGreaterThan(0);
      const block = appCss.slice(at, appCss.indexOf('\n  }\n', at));
      expect(block).toContain(
        `.app-nav[data-items='${items}'] .app-nav-item:not([aria-current]) .app-nav-label {\n      display: none;`,
      );
      expect(block).toContain(
        `.app-nav[data-items='${items}'] .app-nav-item[aria-current] .app-nav-label {\n      overflow: visible;\n      max-width: none;`,
      );
    }
    expect(navSrc).toMatch(/data-items=\{itemCount\}/);
  });

  test('the button is a line over the capsule, as wide as the dock, 52px tall', () => {
    expect(rule('  .app-dock-row')).toMatch(/flex-wrap: wrap;/);
    const action = rule('  .app-dock-action');
    expect(action).toMatch(/order: -1;/);
    expect(action).toMatch(/flex: 0 0 100%;/);
    expect(appCss).toContain('--app-main-btn-h-own: max(52px, calc(38px + 0.875rem));');
    const btn = rule('  .app-main-btn');
    expect(btn).toMatch(/width: 100%;/);
    expect(btn).toMatch(/min-height: var\(--app-main-btn-h-own\);/);
    expect(btn).toMatch(/min-width: 44px;/);
    // The dock tools stay circles of the capsule's height.
    expect(appCss).toContain(`--app-main-btn-d: ${light['--app-nav-h']};`);
    expect(rule('.app-dock-tool')).not.toMatch(/padding/);
  });

  test('no grey ring round the button; it carries the nav shadow (owner, 2026-11-15)', () => {
    const capsule = rule('  .app-main-capsule');
    expect(capsule).not.toMatch(/background|box-shadow|border/);
    expect(appCss).not.toMatch(/\.app-main-capsule,/);
    expect(rule('  .app-main-btn')).toMatch(/box-shadow: var\(--shadow-nav\);/);
  });

  test('why it is inactive is on the screen while it is, and is always its description', () => {
    expect(buttonSrc).toMatch(/const hasHint = !!hint && hint !== state\?\.text;/);
    expect(buttonSrc).not.toMatch(/hintOpen|HINT_MS/);
    expect(buttonSrc).toMatch(/<span id="page-main-button-hint" className="sr-only">/);
    expect(buttonSrc).toMatch(/aria-describedby=\{hint \? 'page-main-button-hint' : undefined\}/);
  });

  test('its words are on it, and are its accessible name', () => {
    expect(buttonSrc).toMatch(/aria-label=\{state\.text\}/);
    expect(buttonSrc).toMatch(/data-testid="page-main-button-text"[^>]*>\s*\{state\.text\}\s*</);
  });

  test('a count shows once: not beside words that say it already', () => {
    expect(buttonSrc).toMatch(/state\.badge && !state\.text\.includes\(String\(state\.badge\)\)/);
    expect(navSrc).toMatch(/\$\{NAV_BADGE_COUNT_CLASS\}/);
  });

  test('every tab keeps its name', () => {
    // Each NavItem is given an aria-label (the full name, with its badge).
    expect(navSrc).toMatch(/aria-label=\{ariaLabel\}/);
    expect(navSrc).not.toMatch(/ariaLabel=\{undefined\}/);
  });

  test('the page keeps room for the dock, not for two bars', () => {
    expect(appCss).toContain(
      'padding-bottom: calc(var(--app-nav-reserve) + var(--app-main-btn-h, 0px));',
    );
    expect(appCss).not.toMatch(/\[data-main-button\] \.app-main \{/);
  });

  test('the nav comes first for Tab, and the dock is outside the swipe pager', () => {
    const dock = shellSrc.indexOf('className="app-dock"');
    expect(dock).toBeGreaterThan(shellSrc.indexOf('</SwipePager>'));
    expect(shellSrc.indexOf('<BottomNav', dock)).toBeLessThan(
      shellSrc.indexOf('<PageMainButton', dock),
    );
  });
});

/**
 * Owner 2026-11-16: no ghost of the dock, and the page's edges fade the
 * same during a tab's transition as at rest.
 */
describe('the dock and the edge fades in motion', () => {
  const buttonSrc = readFileSync(
    join(import.meta.dir, '..', 'shell', 'PageMainButton.tsx'),
    'utf8',
  );
  const shellSrc = readFileSync(join(import.meta.dir, '..', 'Shell.tsx'), 'utf8');

  test('the old dock picture is dropped, not cross-faded with the new one', () => {
    expect(appCss).toMatch(/::view-transition-old\(app-dock\)[^{]*\{\s*display:\s*none/);
    expect(appCss).toMatch(/::view-transition-new\(app-dock\)[\s\S]*?\{\s*animation:\s*none/);
  });

  test('the edge fades are their own groups, after the page, so it never covers them', () => {
    expect(appCss).toContain("html[data-vt='tab'] .app-top-veil");
    expect(appCss).toContain("html[data-vt='tab'] .app-fade-bottom");
    const main = shellSrc.indexOf('<main');
    expect(shellSrc.indexOf('<TopVeil />')).toBeGreaterThan(main);
    expect(shellSrc.indexOf('app-fade-bottom')).toBeGreaterThan(main);
  });

  test("the main button's room moves by FLIP, not by animating layout, and a dropped button leaves", () => {
    expect(appCss).not.toMatch(/transition:\s*--app-dock-btn-slot/);
    expect(appCss).not.toMatch(/transition:[^;]*\bleft var/);
    expect(buttonSrc).toMatch(/flipDock\(/);
    expect(appCss).toMatch(/\.app-main-btn\[data-leaving\]/);
    expect(buttonSrc).toMatch(/data-leaving=/);
  });

  test('the page scrolls under the top of the screen, which is not a strip', () => {
    expect(appCss).toMatch(/\.app-main \{[^}]*padding-top: var\(--app-top-inset/);
    expect(shellSrc).not.toContain('<TopBar');
  });
});

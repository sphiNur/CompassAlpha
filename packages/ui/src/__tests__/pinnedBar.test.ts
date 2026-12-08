/**
 * Owner 2026-12-08: on the order page the category bar looked as if it
 * floated over the list, because rows that had scrolled under it showed
 * again above it. A page with a pinned bar says so on <html>, and the
 * app's top veil is solid there (apps/web styles/index.css).
 */
import { describe, expect, test } from 'bun:test';
import { PINNED_BAR_ATTR, markPinnedBar } from '../components/StickyPageBar';

function fakeRoot() {
  const attrs = new Set<string>();
  return {
    attrs,
    setAttribute: (name: string) => void attrs.add(name),
    removeAttribute: (name: string) => void attrs.delete(name),
  };
}

describe('the mark of a pinned bar', () => {
  test('is on the root while the bar is on the page', () => {
    const root = fakeRoot();
    const unmark = markPinnedBar(root);
    expect(root.attrs.has(PINNED_BAR_ATTR)).toBe(true);
    unmark();
    expect(root.attrs.has(PINNED_BAR_ATTR)).toBe(false);
  });

  test('stays when the next page puts its bar up before the last one is gone', () => {
    const root = fakeRoot();
    const first = markPinnedBar(root);
    const second = markPinnedBar(root);
    first();
    expect(root.attrs.has(PINNED_BAR_ATTR)).toBe(true);
    second();
    expect(root.attrs.has(PINNED_BAR_ATTR)).toBe(false);
  });

  test('a bar taken down twice does not take the next bar’s mark', () => {
    const root = fakeRoot();
    const first = markPinnedBar(root);
    const second = markPinnedBar(root);
    first();
    first();
    expect(root.attrs.has(PINNED_BAR_ATTR)).toBe(true);
    second();
    expect(root.attrs.has(PINNED_BAR_ATTR)).toBe(false);
  });
});

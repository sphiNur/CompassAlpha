/**
 * The frame of the new interface, drawn and tapped (roadmap P2-03).
 *
 * A page test: run by `pnpm test:pages` with a DOM (next/testing/dom.ts),
 * not by the unit tests, which is why its name does not end in `.test`.
 * The frame takes everything it shows as props, so nothing here needs a
 * session, a server or an address bar.
 */
import { describe, expect, it, mock } from 'bun:test';
import * as rtl from '@testing-library/react';
import type { BarItem } from '../access';
import { Frame, type FrameProps } from '../Frame';
import type { NextRoute } from '../routes';

const A = '3f2b8c1e-9a4d-4e7f-b6a5-0c1d2e3f4a5b';
const B = '11111111-2222-4333-8444-555555555555';

const BAR: BarItem[] = [
  { key: 'today', route: { name: 'today' } },
  { key: 'order', route: { name: 'order', storeId: A } },
  { key: 'receive', route: { name: 'receive', storeId: A } },
  { key: 'more', route: { name: 'more' } },
];

function draw(over: Partial<FrameProps> = {}) {
  const taps = {
    onGo: mock((_route: NextRoute) => {}),
    onPickStore: mock((_storeId: string) => {}),
    onOpenUnsynced: mock(() => {}),
    onOpenMe: mock(() => {}),
  };
  const props: FrameProps = {
    screenKey: '/n/today',
    title: 'Today',
    store: null,
    stores: [],
    dateText: 'Thu, Dec 3',
    unsynced: { waiting: 0, held: 0 },
    person: { name: 'Aziza Karimova', avatarUrl: null },
    onBack: null,
    topInset: '0px',
    bar: BAR,
    activeBar: 'today',
    children: <p data-testid="the-screen">the screen</p>,
    ...taps,
    ...over,
  };
  const view = rtl.render(<Frame {...props} />);
  const q = (id: string) => view.container.ownerDocument.querySelector(`[data-testid="${id}"]`);
  return { ...view, taps, q };
}

describe('the frame', () => {
  it('draws the first line, the screen and the bar', () => {
    const { q } = draw();
    expect(q('next-header')).not.toBeNull();
    expect(q('the-screen')?.textContent).toBe('the screen');
    expect(q('next-main')?.id).toBe('main-content');
    expect(q('next-title')?.textContent).toBe('Today');
    expect(q('next-title')?.tagName).toBe('H1');
    expect(q('next-date')?.textContent).toBe('Thu, Dec 3');
  });

  it('every bar item has its word, and the lit one says it is the page', () => {
    const { q } = draw();
    for (const { key } of BAR) {
      const item = q(`next-bar-${key}`)!;
      expect(item.querySelector('.next-bar-label')?.textContent?.trim()).not.toBe('');
      expect(item.getAttribute('aria-current') === 'page').toBe(key === 'today');
    }
  });

  it('a tap on a bar item asks for its screen', () => {
    const { q, taps } = draw();
    rtl.fireEvent.click(q('next-bar-receive')!);
    expect(taps.onGo.mock.calls).toEqual([[{ name: 'receive', storeId: A }]]);
  });

  it('a bar with one item is not drawn', () => {
    const { q } = draw({ bar: [{ key: 'me', route: { name: 'me' } }], activeBar: 'me' });
    expect(q('next-bar')).toBeNull();
  });

  it('a store’s screen names the store; the title stays the page’s heading', () => {
    const { q, container } = draw({
      store: { id: A, name: 'Seoul' },
      stores: [{ id: A, name: 'Seoul' }],
    });
    expect(q('next-store')?.textContent).toBe('Seoul');
    // One store: nothing to pick, so not a button.
    expect(q('next-store')?.tagName).toBe('SPAN');
    expect(container.querySelector('h1')?.textContent).toBe('Today');
  });

  it('with two stores the name opens the list, and a tap picks the other', () => {
    const { q, taps } = draw({
      store: { id: A, name: 'Seoul' },
      stores: [
        { id: A, name: 'Seoul' },
        { id: B, name: 'Hotel' },
      ],
    });
    expect(q('next-store')?.tagName).toBe('BUTTON');
    expect(q('next-store-list')).toBeNull();
    rtl.fireEvent.click(q('next-store')!);
    expect(q(`next-store-${A}`)?.getAttribute('aria-current') === 'true').toBe(true);
    rtl.fireEvent.click(q(`next-store-${B}`)!);
    expect(taps.onPickStore.mock.calls).toEqual([[B]]);
  });

  it('what has not been sent shows only when there is some, and opens its list', () => {
    expect(draw().q('next-unsynced')).toBeNull();
    rtl.cleanup();
    const { q, taps } = draw({ unsynced: { waiting: 2, held: 0 } });
    expect(q('next-unsynced')?.textContent).toBe('2');
    expect(q('next-unsynced')?.hasAttribute('data-held')).toBe(false);
    rtl.fireEvent.click(q('next-unsynced')!);
    expect(taps.onOpenUnsynced).toHaveBeenCalledTimes(1);
    rtl.cleanup();
    const held = draw({ unsynced: { waiting: 1, held: 2 } });
    expect(held.q('next-unsynced')?.textContent).toBe('3');
    expect(held.q('next-unsynced')?.hasAttribute('data-held')).toBe(true);
  });

  it('the picture opens Me', () => {
    const { q, taps } = draw();
    rtl.fireEvent.click(q('next-avatar')!);
    expect(taps.onOpenMe).toHaveBeenCalledTimes(1);
  });

  it('Back is drawn only where the frame is asked to', () => {
    expect(draw().q('next-back')).toBeNull();
    rtl.cleanup();
    const onBack = mock(() => {});
    const { q } = draw({ onBack });
    rtl.fireEvent.click(q('next-back')!);
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it('every button of the frame has a name a screen reader can say', () => {
    const { container } = draw({
      onBack: () => {},
      unsynced: { waiting: 1, held: 0 },
      store: { id: A, name: 'Seoul' },
      stores: [
        { id: A, name: 'Seoul' },
        { id: B, name: 'Hotel' },
      ],
    });
    for (const button of container.querySelectorAll('button')) {
      const name = button.getAttribute('aria-label') ?? button.textContent ?? '';
      expect(name.trim()).not.toBe('');
    }
  });
});

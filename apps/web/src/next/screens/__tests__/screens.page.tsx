/**
 * Today, Me and the list of changes not sent, drawn and tapped (roadmap
 * P2-05). A page test: `pnpm test:pages`. The screens take what they
 * show as props, so nothing here needs a session or a server.
 */
import { beforeAll, describe, expect, it, mock } from 'bun:test';
import * as rtl from '@testing-library/react';
import type { Todo } from '@compass/contracts/home';
import { loadCatalog, type Locale } from '@compass/i18n';
import type { BarItem } from '../../app/access';
import { BottomBar } from '../../app/BottomBar';
import type { NextRoute } from '../../app/routes';
import { badgesFor } from '../../app/todos';
import type { Look, Me } from '../../data/useMe';
import type { Today } from '../../data/useToday';
import type { UnsentChange } from '../../data/useUnsentChanges';
import { WordsIn } from '../../kit';
import { MePage } from '../MePage';
import { MeSyncPage } from '../MeSyncPage';
import { TodayPage } from '../TodayPage';

beforeAll(async () => {
  await Promise.all((['en', 'ru', 'zh', 'uz'] satisfies Locale[]).map(loadCatalog));
});

const A = '3f2b8c1e-9a4d-4e7f-b6a5-0c1d2e3f4a5b';
const RUN = '9d1c2b3a-4e5f-4a6b-8c7d-0e1f2a3b4c5d';

function draw(ui: React.ReactNode, locale: Locale = 'en') {
  const view = rtl.render(<WordsIn locale={locale}>{ui}</WordsIn>);
  const doc = view.container.ownerDocument;
  const q = (id: string) => doc.querySelector<HTMLElement>(`[data-testid="${id}"]`);
  const all = (id: string) => [...doc.querySelectorAll<HTMLElement>(`[data-testid="${id}"]`)];
  return { ...view, q, all };
}

const TODOS: Todo[] = [
  {
    kind: 'approve',
    storeId: A,
    storeName: 'Seoul',
    date: '2026-12-07',
    orders: 2,
    lines: 28,
    estimate: '3700000.00',
  },
  { kind: 'receive', storeId: A, storeName: 'Seoul', runId: RUN, runDate: '2026-12-06', lines: 4 },
  { kind: 'purchase', runId: RUN, runDate: '2026-12-06', status: 'delivering' },
  { kind: 'buy', orders: 3, stores: 2, estimate: null },
  { kind: 'dayclose', storeId: A, storeName: 'Seoul', date: '2026-12-07' },
  { kind: 'enroll', storeId: A, storeName: 'Seoul', date: '2026-12-07', people: 2 },
];

const today = (over: Partial<Today> = {}): Today => ({
  todos: TODOS,
  loaded: true,
  failed: false,
  offline: false,
  behind: false,
  readAt: Date.now(),
  retry: mock(() => {}),
  ...over,
});

describe('Today', () => {
  it('lists what waits, each thing with its store, and opens its screen on a tap', () => {
    const onGo = mock((_route: NextRoute) => {});
    const { q, all } = draw(<TodayPage today={today()} onGo={onGo} />);
    expect(q('next-today')?.dataset.count).toBe('6');
    expect(q('next-today')?.querySelector('h2')?.textContent).toBe('Waiting for you: 6');
    const review = q('next-todo-approve')!;
    expect(review.textContent).toContain('Review the order: Seoul');
    expect(review.textContent).toContain('products: 28');
    expect(review.querySelector('[data-testid="money"]')?.textContent).toBe('3,700,000');
    expect(q('next-todo-purchase')?.textContent).toContain('Being delivered to the stores');
    expect(all('row-open').length).toBe(6);

    rtl.fireEvent.click(review.querySelector('[data-testid="row-open"]')!);
    expect(onGo).toHaveBeenLastCalledWith({ name: 'approveStore', storeId: A, date: '2026-12-07' });
    rtl.fireEvent.click(q('next-todo-receive')!.querySelector('[data-testid="row-open"]')!);
    expect(onGo).toHaveBeenLastCalledWith({ name: 'receive', storeId: A, runId: RUN });
  });

  it('an amount the reader may not see is not drawn, not even as a dash', () => {
    const { q } = draw(<TodayPage today={today()} onGo={() => {}} />);
    expect(q('next-todo-buy')?.querySelector('[data-testid="money"]')).toBeNull();
    expect(q('next-todo-buy')?.textContent).not.toContain('—');
  });

  it('writes numbers and days the way the language does', () => {
    const { q } = draw(<TodayPage today={today()} onGo={() => {}} />, 'ru');
    expect(q('next-todo-approve')?.querySelector('[data-testid="money"]')?.textContent).toBe(
      '3 700 000',
    );
    expect(q('next-todo-approve')?.textContent).toContain('Проверить заказ: Seoul');
  });

  it('with nothing waiting it says so; before an answer it loads; without one it offers to try again', () => {
    const none = draw(<TodayPage today={today({ todos: [] })} onGo={() => {}} />);
    expect(none.q('next-today')?.dataset.count).toBe('0');
    expect(none.q('state-empty')?.textContent).toContain('Nothing is waiting for you');
    none.unmount();

    const loading = draw(
      <TodayPage today={today({ todos: [], loaded: false, readAt: null })} onGo={() => {}} />,
    );
    expect(loading.q('state-loading')).not.toBeNull();
    expect(loading.q('next-today')).toBeNull();
    loading.unmount();

    const retry = mock(() => {});
    const failed = draw(
      <TodayPage
        today={today({ todos: [], loaded: false, failed: true, readAt: null, retry })}
        onGo={() => {}}
      />,
    );
    rtl.fireEvent.click(failed.q('state-error')!.querySelector('button')!);
    expect(retry).toHaveBeenCalledTimes(1);
  });
});

describe('the numbers on the bar', () => {
  const BAR: BarItem[] = [
    { key: 'today', route: { name: 'today' } },
    { key: 'order', route: { name: 'order', storeId: A } },
    { key: 'receive', route: { name: 'receive', storeId: A } },
    { key: 'more', route: { name: 'more' } },
  ];

  it('an item with something waiting has its number, and says it to a screen reader', () => {
    const { q } = draw(
      <BottomBar items={BAR} active="today" badges={badgesFor(BAR, TODOS)} onGo={() => {}} />,
    );
    expect(q('next-bar-badge-receive')?.textContent).toBe('1');
    expect(q('next-bar-badge-today')?.textContent).toBe('5');
    expect(q('next-bar-badge-order')).toBeNull();
    expect(q('next-bar-receive')?.getAttribute('aria-label')).toBe('Receive, Waiting: 1');
    expect(q('next-bar-order')?.getAttribute('aria-label')).toBeNull();
  });

  it('nothing waiting is no number', () => {
    const { q } = draw(<BottomBar items={BAR} active="today" badges={{}} onGo={() => {}} />);
    for (const { key } of BAR) expect(q(`next-bar-badge-${key}`)).toBeNull();
  });
});

describe('Me', () => {
  function me(over: Partial<Me> = {}): Me {
    return {
      person: {
        name: 'Aziza Karimova',
        avatarUrl: null,
        roles: ['Store manager'],
        stores: ['Seoul', 'Hotel'],
        workspace: 'Eden',
      },
      locale: 'uz',
      setLocale: mock((_l: Locale) => {}),
      secondLocale: null,
      setSecondLocale: mock((_l: Locale | null) => {}),
      saving: false,
      look: 'system',
      setLook: mock((_l: Look) => {}),
      build: 'abc1234',
      ...over,
    };
  }
  const props = (over: Partial<Parameters<typeof MePage>[0]> = {}) => ({
    me: me(),
    unsynced: { waiting: 0, held: 0 },
    onOpenUnsynced: mock(() => {}),
    onLeave: mock(() => {}),
    leaving: false,
    ...over,
  });

  it('says who is signed in, where they work and which build this is', () => {
    const { q } = draw(<MePage {...props()} />);
    expect(q('next-me-name')?.textContent).toBe('Aziza Karimova');
    expect(q('next-me')?.textContent).toContain('Store manager · Eden');
    expect(q('next-me-stores')?.textContent).toBe('Stores: Seoul, Hotel');
    expect(q('next-me-build')?.textContent).toBe('Build: abc1234');
  });

  it('the language is one tap, each written in itself', () => {
    const p = props();
    const { q } = draw(<MePage {...p} />);
    const group = q('next-me-language')!;
    expect(group.getAttribute('role')).toBe('radiogroup');
    expect(q('next-me-language-uz')?.getAttribute('aria-checked')).toBe('true');
    expect(q('next-me-language-ru')?.textContent).toBe('Русский');
    expect(q('next-me-language-ru')?.querySelector('[lang]')?.getAttribute('lang')).toBe('ru');
    rtl.fireEvent.click(q('next-me-language-ru')!);
    expect(p.me.setLocale).toHaveBeenCalledWith('ru');
    // The one already chosen changes nothing.
    rtl.fireEvent.click(q('next-me-language-uz')!);
    expect(p.me.setLocale).toHaveBeenCalledTimes(1);
  });

  it('the second language leaves out the first, and can be off', () => {
    const p = props({ me: me({ secondLocale: 'zh' }) });
    const { q } = draw(<MePage {...p} />);
    expect(q('next-me-second-language-uz')).toBeNull();
    expect(q('next-me-second-language-zh')?.getAttribute('aria-checked')).toBe('true');
    rtl.fireEvent.click(q('next-me-second-language-off')!);
    expect(p.me.setSecondLocale).toHaveBeenCalledWith(null);
    rtl.fireEvent.click(q('next-me-second-language-ru')!);
    expect(p.me.setSecondLocale).toHaveBeenLastCalledWith('ru');
  });

  it('while a language is being saved the choices wait', () => {
    const { q } = draw(<MePage {...props({ me: me({ saving: true }) })} />);
    expect((q('next-me-language-ru') as HTMLButtonElement).disabled).toBe(true);
    expect((q('next-me-look-dark') as HTMLButtonElement).disabled).toBe(false);
  });

  it('light, dark, or as the phone', () => {
    const p = props();
    const { q } = draw(<MePage {...p} />);
    expect(q('next-me-look-system')?.getAttribute('aria-checked')).toBe('true');
    rtl.fireEvent.click(q('next-me-look-dark')!);
    expect(p.me.setLook).toHaveBeenCalledWith('dark');
  });

  it('says that everything is sent, or how much is not and opens the list', () => {
    const sent = draw(<MePage {...props()} />);
    expect(sent.q('next-me-unsynced')?.textContent).toContain(
      'Everything on this phone has been sent.',
    );
    expect(sent.q('next-me-open-unsynced')).toBeNull();
    sent.unmount();

    const p = props({ unsynced: { waiting: 1, held: 2 } });
    const { q } = draw(<MePage {...p} />);
    expect(q('next-unsynced')?.hasAttribute('data-held')).toBe(true);
    expect(q('next-unsynced')?.textContent).toContain('3');
    rtl.fireEvent.click(q('next-me-open-unsynced')!.querySelector('[data-testid="row-open"]')!);
    expect(p.onOpenUnsynced).toHaveBeenCalledTimes(1);
  });

  it('offers the way back to the present interface', () => {
    const p = props();
    const { q } = draw(<MePage {...p} />);
    rtl.fireEvent.click(q('next-back-to-classic')!);
    expect(p.onLeave).toHaveBeenCalledTimes(1);
  });
});

describe('the changes not sent', () => {
  const CHANGES: UnsentChange[] = [
    { id: 1, action: 'Record purchase', what: 'Rice 4 × 12,000', when: '21:40', held: true },
    { id: 2, action: 'Change to an order', what: null, when: '21:42', held: false },
  ];
  const calls = () => ({
    retry: mock(() => Promise.resolve()),
    discard: mock(() => Promise.resolve(1)),
  });

  it('lists each change with what it was, when, and whether it is still tried', () => {
    const { all } = draw(<MeSyncPage changes={CHANGES} {...calls()} />);
    const rows = all('next-sync-row');
    expect(rows.length).toBe(2);
    expect(rows[0]!.textContent).toBe('Record purchaseRice 4 × 12,000 · 21:40Could not be sent');
    expect(rows[0]!.querySelector('[data-testid="flag"]')?.getAttribute('data-tone')).toBe(
      'danger',
    );
    expect(rows[1]!.textContent).toBe('Change to an order21:42On its way');
    expect(rows[1]!.querySelector('[data-testid="flag"]')?.getAttribute('data-tone')).toBe('warn');
  });

  it('what could not be sent can be tried again, or discarded after a question', async () => {
    const c = calls();
    const { q } = draw(<MeSyncPage changes={CHANGES} {...c} />);
    expect(q('next-sync-held')?.textContent).toContain('no longer tried on their own');
    await rtl.act(async () => {
      rtl.fireEvent.click(q('next-sync-retry')!);
    });
    expect(c.retry).toHaveBeenCalledTimes(1);

    rtl.fireEvent.click(q('next-sync-discard')!);
    // Asked first: nothing is discarded by the first tap.
    expect(c.discard).not.toHaveBeenCalled();
    const dialog = await rtl.waitFor(() => {
      const found = document.querySelector('[role="dialog"],[role="alertdialog"]');
      if (!found) throw new Error('no question yet');
      return found as HTMLElement;
    });
    expect(dialog.textContent).toContain('Discard 1 unsent change?');
    const confirm = [...dialog.querySelectorAll('button')].find(
      (b) => b.textContent?.trim() === 'Discard',
    )!;
    await rtl.act(async () => {
      rtl.fireEvent.click(confirm);
    });
    expect(c.discard).toHaveBeenCalledTimes(1);
  });

  it('with only changes on their way there is nothing to decide', () => {
    const { q } = draw(<MeSyncPage changes={[CHANGES[1]!]} {...calls()} />);
    expect(q('next-sync-held')).toBeNull();
    expect(q('next-sync-retry')).toBeNull();
  });

  it('with none it says that everything is sent', () => {
    const { q } = draw(<MeSyncPage changes={[]} {...calls()} />);
    expect(q('next-sync')?.dataset.count).toBe('0');
    expect(q('state-empty')?.textContent).toBe('Everything on this phone has been sent.');
  });
});

import { beforeEach, describe, expect, it } from 'bun:test';
import {
  flipTiming,
  isClassicThisStart,
  leaveNextAddress,
  resetShellChoiceForTest,
  shellChangeIsMine,
  showClassicThisStart,
  START_GRACE_MS,
  subscribeClassicThisStart,
  takeShellChangeIsMine,
  wantedVariant,
} from '../shellChoice';

// Roadmap P2-02 (2026-12): which interface this device draws, and when a
// change of it may be drawn.

const A = 'store-a';
const B = 'store-b';
const stores = [{ id: A }, { id: B }];

beforeEach(resetShellChoiceForTest);

describe('wantedVariant', () => {
  it('nobody signed in, or a session from before the setting existed: classic', () => {
    expect(wantedVariant(null, A)).toBe('classic');
    expect(wantedVariant({ stores }, A)).toBe('classic');
  });

  it('follows the store being worked in', () => {
    const session = { stores, ui: { own: null, stores: { [B]: 'next' as const } } };
    expect(wantedVariant(session, A)).toBe('classic');
    expect(wantedVariant(session, B)).toBe('next');
  });

  it('nothing picked, or a store that is no longer theirs: their first store', () => {
    const session = { stores, ui: { own: null, stores: { [A]: 'next' as const } } };
    expect(wantedVariant(session, null)).toBe('next');
    expect(wantedVariant(session, 'a-store-they-left')).toBe('next');
    // "All stores" is not a store.
    expect(wantedVariant({ stores, ui: { own: null, stores: { [B]: 'next' } } }, 'ALL')).toBe(
      'classic',
    );
  });

  it('the person’s own setting wins over the store', () => {
    expect(wantedVariant({ stores, ui: { own: 'classic', stores: { [A]: 'next' } } }, A)).toBe(
      'classic',
    );
    expect(wantedVariant({ stores: [], ui: { own: 'next', stores: {} } }, null)).toBe('next');
  });
});

describe('flipTiming', () => {
  const later = { byThePerson: false, hidden: false, sinceStartMs: 60_000, sessionChanges: 3 };

  it('what the person did themself is drawn at once', () => {
    expect(flipTiming({ ...later, byThePerson: true })).toBe('now');
  });

  it('the server’s first answer of a start is drawn at once', () => {
    expect(flipTiming({ ...later, sinceStartMs: 900, sessionChanges: 1 })).toBe('now');
    expect(flipTiming({ ...later, sinceStartMs: START_GRACE_MS, sessionChanges: 1 })).toBe('now');
  });

  it('a change that arrives while someone is working waits until the page is hidden', () => {
    expect(flipTiming(later)).toBe('whenHidden');
    // The first answer, but long after the start (the phone was offline).
    expect(flipTiming({ ...later, sinceStartMs: START_GRACE_MS + 1, sessionChanges: 1 })).toBe(
      'whenHidden',
    );
    // Early, but not the first answer.
    expect(flipTiming({ ...later, sinceStartMs: 900, sessionChanges: 2 })).toBe('whenHidden');
  });

  it('a page nobody is looking at changes at once', () => {
    expect(flipTiming({ ...later, hidden: true })).toBe('now');
  });
});

describe('what the person did on this device', () => {
  it('shellChangeIsMine is read once', () => {
    expect(takeShellChangeIsMine()).toBe(false);
    shellChangeIsMine();
    expect(takeShellChangeIsMine()).toBe(true);
    expect(takeShellChangeIsMine()).toBe(false);
  });

  it('showClassicThisStart tells whoever listens, and counts as the person’s own doing', () => {
    let told = 0;
    const stop = subscribeClassicThisStart(() => {
      told += 1;
    });
    expect(isClassicThisStart()).toBe(false);
    showClassicThisStart();
    expect(isClassicThisStart()).toBe(true);
    expect(told).toBe(1);
    expect(takeShellChangeIsMine()).toBe(true);
    stop();
    showClassicThisStart();
    expect(told).toBe(1);
  });
});

describe('leaveNextAddress', () => {
  /** A window whose `history.replaceState` is wrapped, the way the new interface's router wraps it. */
  function fakeWindow(pathname: string, hash = '') {
    const told: string[] = [];
    const location = { pathname, hash };
    class FakeHistory {
      state = { kept: true };
      replaceState(_state: unknown, _title: string, url: string): void {
        const [path, rest] = url.split('#');
        location.pathname = path!;
        location.hash = rest === undefined ? '' : `#${rest}`;
      }
    }
    const history = new FakeHistory();
    const own = history.replaceState.bind(history);
    history.replaceState = (state, title, url) => {
      own(state, title, url);
      told.push(url);
    };
    const g = globalThis as Record<string, unknown>;
    const before = { window: g.window, History: g.History };
    g.window = { location, history };
    g.History = FakeHistory;
    return {
      location,
      told,
      restore: () => {
        g.window = before.window;
        g.History = before.History;
      },
    };
  }

  it('resets an address of the new interface, keeps Telegram’s data, and tells no router', () => {
    const w = fakeWindow('/n/s/3f2b8c1e-9a4d-4e7f-b6a5-0c1d2e3f4a5b/order', '#tgWebAppData=x');
    try {
      leaveNextAddress();
      expect(w.location.pathname).toBe('/');
      expect(w.location.hash).toBe('#tgWebAppData=x');
      // Called while the present interface is being drawn: a screen of
      // the new one must not be told to draw again in the middle of it.
      expect(w.told).toEqual([]);
    } finally {
      w.restore();
    }
  });

  it('leaves any other address alone', () => {
    for (const path of ['/', '/order', '/nothing', '/next']) {
      const w = fakeWindow(path);
      try {
        leaveNextAddress();
        expect(w.location.pathname).toBe(path);
      } finally {
        w.restore();
      }
    }
  });
});

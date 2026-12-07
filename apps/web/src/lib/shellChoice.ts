/**
 * Which of the two interfaces this device draws, and when it changes over
 * (roadmap P2-02, 2026-12). The rules about whose setting counts are
 * `shellVariant` in @compass/contracts; the session carries the settings.
 *
 * What this file adds is the moment. The setting can change while the
 * app is open (an administrator moves a store, the session is read
 * again). Swapping the whole interface under someone who is typing a
 * quantity would lose what they are doing, so:
 *   - what the person did themself (picked another store, tapped "back
 *     to the old version") applies at once;
 *   - what the app learns while it starts (the saved session is drawn
 *     first, the server's answer follows) applies at once;
 *   - anything later waits until the page is not being looked at, and
 *     is there when they come back.
 */
import { shellVariant, type SessionUi, type UiVariant } from '@compass/contracts/uiVariant';

/** The interface the settings ask for, in the store being worked in. */
export function wantedVariant(
  session: { ui?: SessionUi; stores: ReadonlyArray<{ id: string }> } | null | undefined,
  currentStoreId: string | null,
): UiVariant {
  if (!session) return 'classic';
  if (session.ui?.own) return session.ui.own;
  // As hooks/useStoreContext.ts: the store picked if it is still theirs,
  // else their first. "All stores" is not a store, and only someone who
  // does not follow a store can pick it.
  const picked = session.stores.some((store) => store.id === currentStoreId)
    ? currentStoreId
    : (session.stores[0]?.id ?? null);
  return shellVariant(session.ui, picked);
}

/** How long after a start the server's first answer still counts as "at start". */
export const START_GRACE_MS = 15_000;

export interface FlipContext {
  /** The person picked another store, or tapped the button that changes it. */
  byThePerson: boolean;
  /** Nobody is looking at the page. */
  hidden: boolean;
  /** Since this start drew its first interface. */
  sinceStartMs: number;
  /** How many times the session has been replaced since then. */
  sessionChanges: number;
}

/** When a change of interface may be drawn. */
export function flipTiming(c: FlipContext): 'now' | 'whenHidden' {
  if (c.byThePerson || c.hidden) return 'now';
  if (c.sessionChanges <= 1 && c.sinceStartMs <= START_GRACE_MS) return 'now';
  return 'whenHidden';
}

// --- what the person did, on this device, in this start -------------------

let mine = false;
let classicThisStart = false;
const listeners = new Set<() => void>();

/** The next change of interface is the person's own doing: draw it at once. */
export function shellChangeIsMine(): void {
  mine = true;
}

/** Reads and clears shellChangeIsMine. */
export function takeShellChangeIsMine(): boolean {
  const was = mine;
  mine = false;
  return was;
}

/**
 * "Back to the old version" when the server could not be told: this
 * start draws the classic interface whatever the settings say. Nothing
 * is saved, so the next start follows the settings again.
 */
export function showClassicThisStart(): void {
  classicThisStart = true;
  mine = true;
  for (const listener of listeners) listener();
}

export function isClassicThisStart(): boolean {
  return classicThisStart;
}

export function subscribeClassicThisStart(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Tests only. */
export function resetShellChoiceForTest(): void {
  mine = false;
  classicThisStart = false;
  listeners.clear();
}

/**
 * Where the new interface's addresses live (P2-03): every screen of it is
 * under this path, and the present interface uses no path at all.
 */
export const NEXT_BASE = '/n';

/**
 * The present interface reads the last part of the address as the tab to
 * open (lib/deepLink.ts), so an address of the new interface must not be
 * left under it: `/n/s/<store>/order` would open Order. Called before the
 * present interface is drawn; Telegram's own data after the `#` stays.
 */
export function leaveNextAddress(): void {
  if (typeof window === 'undefined') return;
  const { pathname, hash } = window.location;
  if (pathname !== NEXT_BASE && !pathname.startsWith(`${NEXT_BASE}/`)) return;
  try {
    // History's own method, not the one on `window.history`: the new
    // interface's router wraps that one to tell its screens of every
    // change, and this runs while the present interface is being drawn.
    // A screen of the new one, still there for that moment, was told to
    // draw again in the middle of it (found by the night story, P2-06).
    History.prototype.replaceState.call(window.history, window.history.state, '', `/${hash}`);
  } catch {
    /* an address we cannot change: the tab it names is opened at worst */
  }
}

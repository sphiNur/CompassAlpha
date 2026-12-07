/**
 * Where the new interface opens (roadmap P2-03), in this order:
 *   1. a link from a notification (the start parameter), once per launch;
 *   2. the address the page was opened or reloaded at;
 *   3. the screen left less than half an hour ago;
 *   4. the person's first screen.
 * A screen the person may not open is skipped, and they are told.
 */
import type { NextRoute } from './routes';

/** Come back within this long and the screen you left is the one you get. */
export const RESUME_WITHIN_MS = 30 * 60_000;

export interface LastScreen {
  /** The address, with its query. */
  path: string;
  /** When it was last on screen. */
  at: number;
  /** Whose it was (user and organisation). */
  owner: string;
}

export interface LandingInput {
  /** The screen of the start parameter, if this launch has one still to open. */
  start: NextRoute | null;
  /** The screen of the current address; null for none or one that names no screen. */
  here: NextRoute | null;
  /** The address is inside the new interface but names no screen. */
  hereIsUnknown: boolean;
  /** The screen left last, already read back from its address. */
  last: { route: NextRoute; at: number; owner: string } | null;
  owner: string;
  now: number;
  first: NextRoute;
  canOpen: (route: NextRoute) => boolean;
}

export interface Landing {
  route: NextRoute;
  why: 'start' | 'address' | 'resume' | 'first';
  /** Something asked for could not be opened: say so. */
  refused: boolean;
}

export function landing(input: LandingInput): Landing {
  const { start, here, last, canOpen } = input;
  let refused = input.hereIsUnknown;
  if (start) {
    if (canOpen(start)) return { route: start, why: 'start', refused: false };
    refused = true;
  }
  if (here && here.name !== 'home') {
    if (canOpen(here)) return { route: here, why: 'address', refused };
    refused = true;
  }
  if (
    last &&
    last.owner === input.owner &&
    last.route.name !== 'home' &&
    input.now - last.at >= 0 &&
    input.now - last.at <= RESUME_WITHIN_MS &&
    canOpen(last.route)
  ) {
    return { route: last.route, why: 'resume', refused };
  }
  return { route: input.first, why: 'first', refused };
}

// --- kept on the device ----------------------------------------------------

const LAST_KEY = 'compass:next:last';
const START_KEY = 'compass:next:start';

/** Storage that may be missing or refuse (private mode, a full disk). */
function store(kind: 'local' | 'session'): Storage | null {
  try {
    return kind === 'local' ? window.localStorage : window.sessionStorage;
  } catch {
    return null;
  }
}

export function readLastScreen(): LastScreen | null {
  try {
    const raw = store('local')?.getItem(LAST_KEY);
    if (!raw) return null;
    const v = JSON.parse(raw) as Partial<LastScreen>;
    return typeof v.path === 'string' && typeof v.at === 'number' && typeof v.owner === 'string'
      ? { path: v.path, at: v.at, owner: v.owner }
      : null;
  } catch {
    return null;
  }
}

export function saveLastScreen(last: LastScreen): void {
  try {
    store('local')?.setItem(LAST_KEY, JSON.stringify(last));
  } catch {
    /* nothing to resume next time */
  }
}

/**
 * Telegram hands the same start parameter to every reload of a launch.
 * It opens its screen once; after that the address is what counts. The
 * session storage lasts exactly as long as the launch.
 */
export function unopenedStartParam(param: string | null): string | null {
  if (!param) return null;
  try {
    return store('session')?.getItem(START_KEY) === param ? null : param;
  } catch {
    return param;
  }
}

export function markStartParamOpened(param: string): void {
  try {
    store('session')?.setItem(START_KEY, param);
  } catch {
    /* it opens again on a reload */
  }
}

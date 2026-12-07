/**
 * What the new interface asks of where it runs (roadmap P2-03): inside
 * Telegram, or in a plain browser. Everything of Telegram's that `next/`
 * uses is behind this file; no other file in `next/` names Telegram or
 * imports its helpers (the boundary test checks). A second host would be
 * a second implementation here.
 */
import { pushTelegramBackHandler } from '@compass/ui';
import { useTelegramChromeInsets } from '../../hooks/useTelegramChromeInsets';
import { getTg, haptic, isInTelegram } from '../../lib/telegram';

export interface Platform {
  kind: 'telegram' | 'browser';
  /**
   * The parameter of the link this launch came from, or null. The host
   * gives the same one again on a reload (app/landing.ts opens it once).
   */
  startParam(): string | null;
  /**
   * True where the host has a Back button of its own, shown while a
   * handler is registered with `onBack`. Where it has none, the frame
   * draws one.
   */
  hostBack: boolean;
  /** Registers what Back does; returns the function that removes it. */
  onBack(handler: () => void): () => void;
  /** A light tap felt in the hand, where the host can. */
  tap(): void;
  /** CSS length: the room the host's own buttons take at the top. */
  topInset: string;
}

const telegram: Platform = {
  kind: 'telegram',
  startParam: () => getTg()?.initDataUnsafe?.start_param?.trim() || null,
  hostBack: true,
  onBack: (handler) => pushTelegramBackHandler(handler),
  tap: () => haptic('light'),
  topInset: 'var(--app-chrome-reserve, calc(var(--app-safe-top) + 36px))',
};

const browser: Platform = {
  kind: 'browser',
  // A browser has no launch; `?startapp=` in the address stands in for
  // one, as in a link to the bot.
  startParam: () => {
    try {
      return new URLSearchParams(window.location.search).get('startapp')?.trim() || null;
    } catch {
      return null;
    }
  },
  hostBack: false,
  onBack: () => () => {},
  tap: () => {},
  topInset: 'var(--app-safe-top)',
};

export function getPlatform(): Platform {
  return isInTelegram() ? telegram : browser;
}

/** Keeps the room for the host's buttons measured; call once, in the frame. */
export function usePlatformInsets(): void {
  useTelegramChromeInsets();
}

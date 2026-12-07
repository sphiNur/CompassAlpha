/**
 * What useVersionCheck does on each poll and visibility change, without its
 * timers, fetch or DOM, so the choices are testable (review TEST3-08,
 * 2026-11-10). The hook's header says why a visible app is never reloaded.
 */
import { HIDDEN_BEFORE_AUTO_RELOAD_MS, mayAutoReload, type ReloadReason } from './reload';

export interface VersionCheckDeps {
  /** The build this page runs. */
  running: string;
  /** The build the server runs, or null when it did not say; a rejection is no answer. */
  serverBuild(): Promise<string | null>;
  now(): number;
  hidden(): boolean;
  /** Writes waiting in the offline queue; a rejection counts as none. */
  queuedWrites(): Promise<number>;
  openSheets(): number;
  mutationsInFlight(): number;
  /** When the person last touched the page or pressed a key (0: never). */
  lastInputAt(): number;
  /** Shows the "new version" prompt; its Reload button calls `reload`. */
  prompt(reload: () => void): void;
  reload(
    reason: Extract<ReloadReason, 'update-accepted' | 'update-while-hidden' | 'update-on-return'>,
  ): void;
}

export interface VersionCheck {
  /** One poll: ask the server, or, with an update waiting, try a background reload. */
  check(): Promise<void>;
  /** The page was hidden or shown. Shown after a long time away: see `cameBack`. */
  visibilityChanged(): void;
}

export function versionCheck(deps: VersionCheckDeps): VersionCheck {
  let updateWaiting = false;
  let hiddenSince: number | null = deps.hidden() ? deps.now() : null;

  const tryBackgroundReload = async () => {
    if (hiddenSince === null) return;
    let queuedWrites = 0;
    try {
      queuedWrites = await deps.queuedWrites();
    } catch {
      /* IDB unavailable: nothing can be queued */
    }
    // Read after the wait: the page may have been shown meanwhile.
    const ok = mayAutoReload({
      hiddenForMs: hiddenSince === null ? null : deps.now() - hiddenSince,
      openSheets: deps.openSheets(),
      mutationsInFlight: deps.mutationsInFlight(),
      queuedWrites,
    });
    if (ok) deps.reload('update-while-hidden');
  };

  /**
   * P2-03 (2026-12): the page is back on screen after a long time away.
   * A phone freezes a page it has put aside, timers included, so the
   * reload meant for a hidden page may never have run and the person is
   * looking at an old build. Ask at once, without waiting for the next
   * poll, and reload if nothing can be lost and they have not touched
   * anything since coming back. Otherwise it is the prompt, as always.
   */
  const cameBack = async (at: number) => {
    if (!updateWaiting) {
      let server: string | null;
      try {
        server = await deps.serverBuild();
      } catch {
        return; // No connection yet: the polls go on.
      }
      if (!server || server === deps.running) return;
    }
    let queuedWrites = 0;
    try {
      queuedWrites = await deps.queuedWrites();
    } catch {
      /* IDB unavailable: nothing can be queued */
    }
    const untouched =
      hiddenSince === null &&
      deps.lastInputAt() < at &&
      deps.openSheets() === 0 &&
      deps.mutationsInFlight() === 0 &&
      queuedWrites === 0;
    if (untouched) {
      deps.reload('update-on-return');
    } else if (!updateWaiting) {
      updateWaiting = true;
      deps.prompt(() => deps.reload('update-accepted'));
    }
  };

  return {
    async check() {
      if (updateWaiting) return tryBackgroundReload();
      let server: string | null;
      try {
        server = await deps.serverBuild();
      } catch {
        return; // A network error: the next poll tries again.
      }
      if (!server || server === deps.running || updateWaiting) return;
      updateWaiting = true;
      // "Later" only dismisses; the background reload above still picks
      // the update up when nothing can be lost.
      deps.prompt(() => deps.reload('update-accepted'));
    },
    visibilityChanged() {
      const was = hiddenSince;
      hiddenSince = deps.hidden() ? deps.now() : null;
      const now = deps.now();
      if (was !== null && hiddenSince === null && now - was >= HIDDEN_BEFORE_AUTO_RELOAD_MS) {
        void cameBack(now);
      }
    },
  };
}

import { useEffect, useState } from 'react';
import { ConfirmSheet } from '@compass/ui';
import { useI18n } from '../hooks/useI18n';
import { useOnline } from '../hooks/useOnline';
import { announce } from '../lib/announce';
import { longWait, pendingChangeCounts } from '../lib/pendingChanges';
import { getTg, isInTelegram } from '../lib/telegram';
import type { PendingWrite } from '../lib/outbox/policy';

/**
 * "N changes waiting to sync" under a page's top bar while the offline
 * outbox holds writes (ORD-3 on 下单; BUY-8 on 采购 and 验收, 2026-10-30).
 * Without it a row saved offline, or while the server was unreachable,
 * looked exactly like one that was never saved.
 *
 * P2-08 (2026-12): and "N changes could not be sent", with Retry and
 * Discard, for the writes replay no longer tries on its own. Such a write
 * used to be deleted with a notice; once that was dismissed the page
 * showed nothing, and a buyer took the purchase for recorded.
 *
 * 2026-12: a change that has waited long says for how long (longWait).
 * While the phone reports a connection, the page also says what to do:
 * the changes are kept on the phone, so the app can be closed and opened
 * again, which is what brings back a page whose requests no longer get
 * through. A phone that reports no connection is told nothing of the
 * kind: there, closing the app would only take the page away.
 *
 * Review COREWEB1-25 (2026-11-11): read out through Shell's live region
 * (announce). Its own role="status" appeared together with its text,
 * which most screen readers do not read.
 */
export function PendingSyncNotice({
  entries,
  saving = false,
  onRetry,
  onDiscard,
}: {
  /** The queued writes, as useOfflineQueue gives them. */
  entries: readonly PendingWrite[];
  saving?: boolean;
  onRetry: () => Promise<void>;
  onDiscard: () => Promise<unknown>;
}) {
  const i18n = useI18n();
  const { waiting, held } = pendingChangeCounts(entries);
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const online = useOnline();
  const now = useClock();
  const long = waiting > 0 ? longWait(entries, now) : null;
  // R2-ORD-5 (2026-10-31): a write still without an answer after a few
  // seconds says so; on a slow network it used to look saved for 30 s.
  const countText = waiting > 0 ? i18n.t('order.pendingSync', { n: waiting }) : null;
  const waitingText =
    long !== null
      ? i18n.t(long.unit === 'hours' ? 'offline.long.hours' : 'offline.long.minutes', {
          n: waiting,
          t: long.value,
        })
      : (countText ?? (saving && held === 0 ? i18n.t('common.savingSlow') : null));
  const adviceText = long !== null && online ? i18n.t('offline.long.advice') : null;
  const heldText = held > 0 ? i18n.t('offline.held.count', { n: held }) : null;
  // Read out without the minutes, which would be read again as they pass.
  const spoken =
    [heldText, long !== null ? countText : waitingText, adviceText].filter(Boolean).join(' ') ||
    null;
  useEffect(() => {
    announce(spoken);
  }, [spoken]);
  if (spoken === null) return null;

  const run = (action: () => Promise<unknown>) => {
    setBusy(true);
    void action()
      .catch(() => undefined)
      .finally(() => setBusy(false));
  };
  return (
    <div className="px-4 pt-2 text-old-label" data-testid="pending-sync">
      {heldText !== null && (
        <div
          className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[var(--c-danger-ink)]"
          data-testid="pending-sync-held"
        >
          <span>{heldText}</span>
          <button
            type="button"
            className="press min-h-[44px] font-semibold underline disabled:opacity-50"
            data-testid="pending-sync-retry"
            disabled={busy}
            onClick={() => run(onRetry)}
          >
            {i18n.t('common.retry')}
          </button>
          <button
            type="button"
            className="press min-h-[44px] underline disabled:opacity-50"
            data-testid="pending-sync-discard"
            disabled={busy}
            onClick={() => setConfirming(true)}
          >
            {i18n.t('offline.held.discard')}
          </button>
        </div>
      )}
      {waitingText !== null && adviceText === null && (
        <div className="text-[var(--c-warning-fg)]" data-testid="pending-sync-waiting">
          {waitingText}
        </div>
      )}
      {adviceText !== null && (
        <div className="text-[var(--c-danger-ink)]" data-testid="pending-sync-long">
          <div className="font-semibold">{waitingText}</div>
          <div>{adviceText}</div>
          <button
            type="button"
            className="press min-h-[44px] font-semibold underline"
            data-testid="pending-sync-reopen"
            onClick={startAgain}
          >
            {i18n.t(isInTelegram() ? 'auth.reopen.close' : 'app.update.reload')}
          </button>
        </div>
      )}
      <ConfirmSheet
        open={confirming}
        danger
        irreversible
        title={i18n.t('offline.held.discardTitle', { n: held })}
        body={i18n.t('offline.held.discardBody')}
        confirmLabel={i18n.t('offline.held.discard')}
        pending={busy}
        onCancel={() => setConfirming(false)}
        onConfirm={() => {
          setConfirming(false);
          run(onDiscard);
        }}
      />
    </div>
  );
}

/** Inside Telegram the app closes (the person opens it again); a browser loads the page again. */
function startAgain(): void {
  if (isInTelegram()) getTg()?.close();
  else window.location.reload();
}

/**
 * The time, read again every half minute and whenever the page comes
 * back on screen (a phone stops the timers of a page it has put aside).
 */
function useClock(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const read = () => setNow(Date.now());
    const timer = setInterval(read, 30_000);
    document.addEventListener('visibilitychange', read);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', read);
    };
  }, []);
  return now;
}

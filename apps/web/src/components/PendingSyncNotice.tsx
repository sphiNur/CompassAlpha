import { useEffect, useState } from 'react';
import { ConfirmSheet } from '@compass/ui';
import { useI18n } from '../hooks/useI18n';
import { announce } from '../lib/announce';
import { pendingChangeCounts } from '../lib/pendingChanges';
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
  // R2-ORD-5 (2026-10-31): a write still without an answer after a few
  // seconds says so; on a slow network it used to look saved for 30 s.
  const waitingText =
    waiting > 0
      ? i18n.t('order.pendingSync', { n: waiting })
      : saving && held === 0
        ? i18n.t('common.savingSlow')
        : null;
  const heldText = held > 0 ? i18n.t('offline.held.count', { n: held }) : null;
  const spoken = [heldText, waitingText].filter(Boolean).join(' ') || null;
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
      {waitingText !== null && <div className="text-[var(--c-warning-fg)]">{waitingText}</div>}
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

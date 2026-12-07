/**
 * The changes this phone has not been able to send, one by one (roadmap
 * P2-05): what was done, about what, when, and whether it is still on
 * its way or no longer tried on its own. For the second kind: try again,
 * or discard them (after a question; a discarded change is gone).
 */
import { useState } from 'react';
import { ConfirmSheet } from '@compass/ui';
import type { UnsentChanges } from '../data/useUnsentChanges';
import { Button, EmptyNote, Flag, Row, useWords } from '../kit';

export function MeSyncPage({ changes, retry, discard }: UnsentChanges) {
  const words = useWords();
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  const held = changes.filter((c) => c.held).length;
  const run = (action: () => Promise<unknown>) => {
    setBusy(true);
    void action()
      .catch(() => undefined)
      .finally(() => setBusy(false));
  };

  if (changes.length === 0) {
    return (
      <div data-testid="next-sync" data-count={0}>
        <EmptyNote title={words.t('next.me.notSent.none')} />
      </div>
    );
  }
  return (
    <div data-testid="next-sync" data-count={changes.length} className="pb-8">
      {held > 0 ? (
        <div data-testid="next-sync-held" className="flex flex-col gap-3 px-page pb-2 pt-4">
          <p className="text-body text-[var(--c-fg)]">{words.t('next.sync.heldNote')}</p>
          <div className="flex gap-3">
            <Button data-testid="next-sync-retry" loading={busy} onClick={() => run(retry)}>
              {words.t('common.retry')}
            </Button>
            <Button
              variant="secondary"
              data-testid="next-sync-discard"
              disabled={busy}
              onClick={() => setAsking(true)}
            >
              {words.t('offline.held.discard')}
            </Button>
          </div>
        </div>
      ) : null}
      <ul>
        {changes.map((change) => (
          <li key={change.id}>
            <Row
              testId="next-sync-row"
              title={change.action}
              detail={[change.what, change.when].filter(Boolean).join(' · ')}
              flags={
                <Flag tone={change.held ? 'danger' : 'warn'}>
                  {words.t(change.held ? 'next.sync.held' : 'next.sync.waiting')}
                </Flag>
              }
            />
          </li>
        ))}
      </ul>
      <ConfirmSheet
        open={asking}
        danger
        irreversible
        title={words.t('offline.held.discardTitle', { n: held })}
        body={words.t('offline.held.discardBody')}
        confirmLabel={words.t('offline.held.discard')}
        pending={busy}
        onCancel={() => setAsking(false)}
        onConfirm={() => {
          setAsking(false);
          run(discard);
        }}
      />
    </div>
  );
}

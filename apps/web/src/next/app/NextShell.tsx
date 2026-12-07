/**
 * The new interface's outer frame (roadmap P2-02, 2026-12).
 *
 * For now it is one page that says the new version is still being built,
 * with the way back. The frame itself (header, bottom bar, routes) comes
 * with P2-03. It is loaded only for the people an administrator has
 * switched (app/ShellSwitch.tsx), never with the app's start.
 */
import { Button, EmptyState } from '@compass/ui';
import { useI18n } from '../../hooks/useI18n';
import { applyRefreshedSession } from '../../lib/refreshSession';
import { shellChangeIsMine, showClassicThisStart } from '../../lib/shellChoice';
import { trpc } from '../../lib/trpc';

export function NextShell() {
  const i18n = useI18n();
  const leave = trpc.auth.leaveNextUi.useMutation({
    onSuccess: (session) => {
      shellChangeIsMine();
      applyRefreshedSession(session);
    },
    // The way back must work without a connection too: this start goes on
    // in the old version; the choice is not recorded, so the next start
    // follows the settings again.
    onError: () => showClassicThisStart(),
  });
  return (
    <main
      id="main-content"
      data-testid="next-shell"
      className="flex h-full flex-col items-center justify-center px-4"
    >
      <EmptyState
        title={i18n.t('next.placeholder.title')}
        description={i18n.t('next.placeholder.body')}
        action={
          <Button
            data-testid="next-back-to-classic"
            loading={leave.isPending}
            onClick={() => leave.mutate()}
          >
            {i18n.t('next.backToClassic')}
          </Button>
        }
      />
    </main>
  );
}

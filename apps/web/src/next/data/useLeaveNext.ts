/**
 * The way back to the present interface (P2-02): the person's own choice
 * is recorded, so the next start is the present one too.
 */
import { applyRefreshedSession } from '../../lib/refreshSession';
import { shellChangeIsMine, showClassicThisStart } from '../../lib/shellChoice';
import { trpc } from '../../lib/trpc';

export function useLeaveNext(): { leave(): void; leaving: boolean } {
  const mutation = trpc.auth.leaveNextUi.useMutation({
    onSuccess: (session) => {
      shellChangeIsMine();
      applyRefreshedSession(session);
    },
    // It must work without a connection too: this start goes on in the
    // present interface; the choice is not recorded, so the next start
    // follows the settings again.
    onError: () => showClassicThisStart(),
  });
  return { leave: () => mutation.mutate(), leaving: mutation.isPending };
}

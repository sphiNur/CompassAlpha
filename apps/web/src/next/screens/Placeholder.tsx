/**
 * A screen of the new interface that is not built yet (P2-03): it says
 * so, and offers the way back to the present interface, where the work
 * can be done today.
 */
import { useLeaveNext } from '../data/useLeaveNext';
import { Button, EmptyNote, useWords } from '../kit';

export function Placeholder({ screen }: { screen: string }) {
  const words = useWords();
  const { leave, leaving } = useLeaveNext();
  return (
    <div
      data-testid="next-placeholder"
      data-screen={screen}
      className="flex min-h-full flex-col items-center justify-center"
    >
      <EmptyNote
        title={words.t('next.placeholder.title')}
        body={words.t('next.placeholder.body')}
        action={
          <Button data-testid="next-back-to-classic" loading={leaving} onClick={leave}>
            {words.t('next.backToClassic')}
          </Button>
        }
      />
    </div>
  );
}

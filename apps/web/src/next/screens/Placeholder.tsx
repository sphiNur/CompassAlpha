/**
 * A screen of the new interface that is not built yet (P2-03): it says
 * so, and offers the way back to the present interface, where the work
 * can be done today.
 */
import { Button, EmptyState } from '@compass/ui';
import { useI18n } from '../../hooks/useI18n';
import { useLeaveNext } from '../data/useLeaveNext';

export function Placeholder({ screen }: { screen: string }) {
  const i18n = useI18n();
  const { leave, leaving } = useLeaveNext();
  return (
    <div
      data-testid="next-placeholder"
      data-screen={screen}
      className="flex min-h-full flex-col items-center justify-center px-4 py-8"
    >
      <EmptyState
        title={i18n.t('next.placeholder.title')}
        description={i18n.t('next.placeholder.body')}
        action={
          <Button data-testid="next-back-to-classic" loading={leaving} onClick={leave}>
            {i18n.t('next.backToClassic')}
          </Button>
        }
      />
    </div>
  );
}

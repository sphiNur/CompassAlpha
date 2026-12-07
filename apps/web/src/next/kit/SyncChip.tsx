/**
 * What this device has not been able to send yet (roadmap P2-04; the
 * counts are P2-08's). Drawn only when there is something: amber while
 * it is on its way, red once some of it could not be sent and waits for
 * the person. A tap opens the list.
 *
 * In the first line of a screen it is the sign and the count; with
 * `withWords` it says it in words.
 */
import { cn } from '@compass/ui';
import { useWords } from './words';

export interface SyncChipProps {
  /** Changes still on their way. */
  waiting: number;
  /** Changes that could not be sent and are no longer tried on their own. */
  held: number;
  onClick(): void;
  withWords?: boolean;
  className?: string;
}

export function SyncChip({ waiting, held, onClick, withWords, className }: SyncChipProps) {
  const words = useWords();
  const count = waiting + held;
  if (count <= 0) return null;
  const said = words.t(held > 0 ? 'next.header.notSentHeld' : 'next.header.notSent', { n: count });
  return (
    <button
      type="button"
      data-testid="next-unsynced"
      data-held={held > 0 ? '' : undefined}
      aria-label={withWords ? undefined : said}
      onClick={onClick}
      className={cn(
        'press flex h-tap min-w-tap flex-none items-center justify-center gap-1 rounded-full px-2 text-sub font-semibold active:bg-[var(--c-surface-2)]',
        held > 0 ? 'text-[var(--c-danger)]' : 'text-[var(--c-warning-fg)]',
        className,
      )}
    >
      <svg
        width={18}
        height={18}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden
        className="flex-none"
      >
        <path d="M20 12a8 8 0 1 1-2.3-5.6" />
        <path d="M20 4v5h-5" />
      </svg>
      {withWords ? <span>{said}</span> : <span aria-hidden>{count}</span>}
    </button>
  );
}

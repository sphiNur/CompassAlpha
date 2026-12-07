/**
 * An exception on a row: more bought than ordered, less delivered, a
 * price unlike the last one (roadmap P2-04, design 06 §4 and §7).
 *
 * Amber is for what someone should look at, red for what went wrong.
 * Never colour alone: a flag always has its words ("2.3 kg more") and a
 * sign in front of them. With `onClick` it is a button that opens the
 * reason, and takes a tap of 44 px.
 */
import type { ReactNode } from 'react';
import { cn } from '@compass/ui';

export type FlagTone = 'warn' | 'danger';

const TONE: Record<FlagTone, string> = {
  warn: 'bg-[var(--c-warn-bg)] text-[var(--c-warn-ink)]',
  danger: 'bg-[var(--c-danger-bg)] text-[var(--c-danger-ink)]',
};

function Sign({ tone }: { tone: FlagTone }) {
  return (
    <svg
      width={14}
      height={14}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      aria-hidden
      className="flex-none"
    >
      {tone === 'warn' ? <path d="M8 3v6M8 12.5v.5" /> : <path d="M4 4l8 8M12 4l-8 8" />}
    </svg>
  );
}

export interface FlagProps {
  tone: FlagTone;
  children: ReactNode;
  /** Opens the reason. */
  onClick?: () => void;
  className?: string;
}

export function Flag({ tone, children, onClick, className }: FlagProps) {
  const look = cn(
    'inline-flex min-h-7 max-w-full items-center gap-1 rounded-md px-2 text-min font-medium',
    TONE[tone],
    className,
  );
  const inside = (
    <>
      <Sign tone={tone} />
      <span className="truncate">{children}</span>
    </>
  );
  if (!onClick) {
    return (
      <span data-testid="flag" data-tone={tone} className={look}>
        {inside}
      </span>
    );
  }
  return (
    <button
      type="button"
      data-testid="flag"
      data-tone={tone}
      onClick={onClick}
      className={cn(look, 'hit-44 press')}
    >
      {inside}
    </button>
  );
}

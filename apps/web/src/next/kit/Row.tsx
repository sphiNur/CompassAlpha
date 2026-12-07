/**
 * A row of a list (roadmap P2-04, design 06 §7): what it is on the left,
 * in up to two lines of name and one of detail; a number or a control on
 * the right; exceptions under the name. At least 56 px tall.
 *
 * With `onClick` the left part is a button and answers a press; what is
 * on the right stays its own control beside it (a button cannot hold
 * another).
 */
import type { ReactNode } from 'react';
import { cn } from '@compass/ui';

export interface RowProps {
  /** The name, in the reader's language. Up to two lines. */
  title: ReactNode;
  /** The same name in the second language, where the person has one. */
  secondTitle?: ReactNode;
  /** Unit, last quantity, stall, time: the smaller grey line. */
  detail?: ReactNode;
  /** Flags, under the name. */
  flags?: ReactNode;
  /** A sign before the name: a tick, a category's picture. */
  start?: ReactNode;
  /** A number, a stepper, a status. */
  end?: ReactNode;
  onClick?: () => void;
  /** The row's name for a test. */
  testId?: string;
  className?: string;
}

export function Row(props: RowProps) {
  const text = (
    <>
      {props.start ? <span className="flex-none">{props.start}</span> : null}
      <span className="flex min-w-0 flex-1 flex-col gap-0.5 py-2 text-start">
        <span className="line-clamp-2 text-body text-[var(--c-fg)]">{props.title}</span>
        {props.secondTitle ? (
          <span className="truncate text-sub text-[var(--c-fg-muted)]">{props.secondTitle}</span>
        ) : null}
        {props.detail ? (
          <span className="truncate text-sub text-[var(--c-fg-muted)]">{props.detail}</span>
        ) : null}
        {props.flags ? <span className="mt-0.5 flex flex-wrap gap-1">{props.flags}</span> : null}
      </span>
    </>
  );
  return (
    <div
      data-testid={props.testId ?? 'row'}
      className={cn('flex min-h-row items-center gap-3 px-page', props.className)}
    >
      {props.onClick ? (
        <button
          type="button"
          data-testid="row-open"
          onClick={props.onClick}
          className="-mx-page flex min-h-row min-w-0 flex-1 items-center gap-3 px-page active:bg-[var(--c-surface-2)]"
        >
          {text}
        </button>
      ) : (
        <div className="flex min-w-0 flex-1 items-center gap-3">{text}</div>
      )}
      {props.end ? <div className="flex flex-none items-center gap-2">{props.end}</div> : null}
    </div>
  );
}

/**
 * The four states every screen of the new interface can be in besides
 * showing its content (roadmap P2-04, design 06 §8): still loading,
 * nothing there, no connection, failed.
 *
 *   Loading  rows shaped like the content, under the frame that is
 *            already there. After eight seconds it says the connection
 *            is slow and offers to try again.
 *   Empty    one sentence on what will appear here and when, and the
 *            next step where there is one.
 *   Offline  a line over the last data: no connection, and from when
 *            the data is.
 *   Failed   one sentence in plain words and "Try again". A reason the
 *            server gave is shown as it translates; otherwise a short
 *            code the person can pass on.
 */
import { useEffect, useState, type ReactNode } from 'react';
import { Button } from './Button';
import { useWords } from './words';

/** After this long, loading says so. */
export const SLOW_AFTER_MS = 8_000;

export function LoadingRows(props: {
  rows?: number;
  onRetry?: () => void;
  /** For a test; a screen leaves it. */
  slowAfterMs?: number;
}) {
  const { rows = 6, onRetry, slowAfterMs = SLOW_AFTER_MS } = props;
  const words = useWords();
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), slowAfterMs);
    return () => clearTimeout(timer);
  }, [slowAfterMs]);
  return (
    <div data-testid="state-loading" role="status" aria-busy="true">
      <span className="sr-only">{words.t('next.kit.loading')}</span>
      {slow ? (
        <div
          data-testid="state-slow"
          className="flex min-h-row items-center justify-between gap-3 px-page text-sub text-[var(--c-fg-muted)]"
        >
          <span>{words.t('next.kit.slow')}</span>
          {onRetry ? (
            <Button variant="secondary" onClick={onRetry}>
              {words.t('common.retry')}
            </Button>
          ) : null}
        </div>
      ) : null}
      <div aria-hidden>
        {Array.from({ length: rows }, (_, i) => (
          <div key={i} className="flex min-h-row items-center gap-3 px-page">
            <div className="flex min-w-0 flex-1 flex-col gap-2">
              <div
                className="h-4 rounded bg-[var(--c-surface-2)]"
                style={{ width: `${55 + ((i * 17) % 30)}%` }}
              />
              <div className="h-3 w-1/3 rounded bg-[var(--c-surface-2)]" />
            </div>
            <div className="h-6 w-16 flex-none rounded bg-[var(--c-surface-2)]" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function EmptyNote(props: { title: ReactNode; body?: ReactNode; action?: ReactNode }) {
  return (
    <div
      data-testid="state-empty"
      className="flex flex-col items-center gap-2 px-page py-10 text-center"
    >
      <p className="text-title text-[var(--c-fg)]">{props.title}</p>
      {props.body ? <p className="text-body text-[var(--c-fg-muted)]">{props.body}</p> : null}
      {props.action ? <div className="mt-2">{props.action}</div> : null}
    </div>
  );
}

/** `time` is when the data on screen was read, already written out ("21:40"). */
export function OfflineNote({ time }: { time?: string }) {
  const words = useWords();
  return (
    <div
      data-testid="state-offline"
      role="status"
      className="flex min-h-9 items-center gap-2 bg-[var(--c-warn-bg)] px-page text-sub text-[var(--c-warn-ink)]"
    >
      <svg
        width={16}
        height={16}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        aria-hidden
        className="flex-none"
      >
        <path d="M3 3l18 18M8.5 16.5a5 5 0 0 1 7 0M5 13a10 10 0 0 1 4-2.6M19 13a10 10 0 0 0-5-2.8M12 20h.01" />
      </svg>
      <span>{time ? words.t('next.kit.offlineSince', { time }) : words.t('next.kit.offline')}</span>
    </div>
  );
}

export function ErrorNote(props: {
  /** The reason in words, where the server's can be translated. */
  message?: ReactNode;
  /** Otherwise a short code the person can pass on. */
  code?: string;
  onRetry?: () => void;
}) {
  const words = useWords();
  return (
    <div
      data-testid="state-error"
      role="alert"
      className="flex flex-col items-center gap-2 px-page py-10 text-center"
    >
      <p className="text-title text-[var(--c-fg)]">{props.message ?? words.t('next.kit.failed')}</p>
      {props.code ? (
        <p className="text-sub text-[var(--c-fg-muted)]">
          {words.t('next.kit.failedCode', { code: props.code })}
        </p>
      ) : null}
      {props.onRetry ? (
        <div className="mt-2">
          <Button onClick={props.onRetry}>{words.t('common.retry')}</Button>
        </div>
      ) : null}
    </div>
  );
}

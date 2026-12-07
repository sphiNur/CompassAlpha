/**
 * What waits for the person, from `home.today` (roadmap P2-05): the list
 * on Today and the numbers on the bottom bar are this one query.
 *
 * It is read again when the app comes back in front, when the connection
 * returns, and when a push says an order, a purchase or attendance
 * changed (hooks/realtimeKeys.ts). And it says when what it holds may be
 * old: with a full signal and a server that does not answer, the screen
 * used to show yesterday's numbers as if they were now.
 */
import { useEffect } from 'react';
import type { Todo } from '@compass/contracts/home';
import { useOnline } from '../../hooks/useOnline';
import { trpc } from '../../lib/trpc';

export interface Today {
  todos: readonly Todo[];
  /** An answer is there (it may be an old one, kept on the phone). */
  loaded: boolean;
  /** No answer at all, and the last try failed. */
  failed: boolean;
  /** The phone says it has no connection. */
  offline: boolean;
  /** There is an answer, but the last try to read a newer one failed. */
  behind: boolean;
  /** When the answer on screen was read (this device's clock); null without one. */
  readAt: number | null;
  retry(): void;
}

const NOTHING: readonly Todo[] = [];

export function useToday(): Today {
  const online = useOnline();
  const query = trpc.home.today.useQuery(undefined, {
    staleTime: 30_000,
    retry: 1,
    refetchOnReconnect: true,
    // Each start asks once, however new the answer kept on the phone is:
    // an app closed and opened again within the half minute showed the
    // numbers from before, and a push sent while it was closed is lost.
    refetchOnMount: 'always',
  });
  const { refetch } = query;
  useEffect(() => {
    const onShow = () => {
      if (document.visibilityState === 'visible') void refetch({ cancelRefetch: false });
    };
    document.addEventListener('visibilitychange', onShow);
    return () => document.removeEventListener('visibilitychange', onShow);
  }, [refetch]);

  const loaded = query.data !== undefined;
  return {
    todos: query.data?.todos ?? NOTHING,
    loaded,
    failed: !loaded && query.isError,
    offline: !online,
    behind: loaded && (query.isError || !online),
    readAt: loaded ? query.dataUpdatedAt : null,
    retry: () => void refetch(),
  };
}

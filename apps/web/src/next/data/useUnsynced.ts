/**
 * How many of this device's changes have not reached the server (P2-03):
 * those still on their way, and those that could not be sent and wait
 * for the person (P2-08). Counted per thing changed, not per tap.
 */
import { useMemo } from 'react';
import { useOfflineQueue } from '../../hooks/useOfflineQueue';
import { pendingChangeCounts } from '../../lib/pendingChanges';

export interface Unsynced {
  waiting: number;
  held: number;
}

export function useUnsynced(): Unsynced {
  const { pendingEntries } = useOfflineQueue();
  return useMemo(() => pendingChangeCounts(pendingEntries), [pendingEntries]);
}

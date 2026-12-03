/**
 * What the History list shows before it has rows.
 *
 * The list is not asked for until the stores the reader may see are known
 * (hooks/useReportStore `ready`): asked earlier, it would read every store
 * first. So two requests can be the one the page waits for, and either can
 * be held back with no network. Pure; tests in
 * __tests__/historyLoad.test.ts.
 */
export type HistoryLoad = 'ready' | 'loading' | 'offline';

export function historyLoad(state: {
  /** The list has an answer, a saved one included. */
  hasData: boolean;
  /** The list has no answer and no error yet. */
  listPending: boolean;
  /** The list's request waits for the network. */
  listPaused: boolean;
  /** The stores are known, so the list may be asked for. */
  storesReady: boolean;
  /** The stores' request waits for the network. */
  storesPaused: boolean;
}): HistoryLoad {
  if (state.hasData) return 'ready';
  // Without the stores the list never starts. Its own request is idle
  // then, not paused, and the page showed its skeleton for good.
  if (state.listPaused || (!state.storesReady && state.storesPaused)) return 'offline';
  return state.listPending ? 'loading' : 'ready';
}

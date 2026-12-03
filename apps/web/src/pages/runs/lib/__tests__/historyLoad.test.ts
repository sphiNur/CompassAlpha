import { describe, expect, test } from 'bun:test';
import { historyLoad } from '../historyLoad';

const state = (over: Partial<Parameters<typeof historyLoad>[0]> = {}) => ({
  hasData: false,
  listPending: true,
  listPaused: false,
  storesReady: true,
  storesPaused: false,
  ...over,
});

describe('historyLoad', () => {
  test('the list is on its way', () => {
    expect(historyLoad(state())).toBe('loading');
  });

  test('still loading while the stores are on their way: the list has not started', () => {
    expect(historyLoad(state({ storesReady: false }))).toBe('loading');
  });

  test('no network and no saved stores: the list never starts, and the page says so', () => {
    expect(historyLoad(state({ storesReady: false, storesPaused: true }))).toBe('offline');
  });

  test('no network for the list itself', () => {
    expect(historyLoad(state({ listPaused: true }))).toBe('offline');
  });

  test('a saved answer is shown whatever the network does', () => {
    expect(historyLoad(state({ hasData: true, listPending: false, listPaused: true }))).toBe(
      'ready',
    );
    expect(
      historyLoad(
        state({ hasData: true, listPending: false, storesReady: false, storesPaused: true }),
      ),
    ).toBe('ready');
  });

  test('the stores paused but already known (the top bar shows all stores) changes nothing', () => {
    expect(historyLoad(state({ storesPaused: true }))).toBe('loading');
  });

  test('an answered or failed list is not loading', () => {
    expect(historyLoad(state({ listPending: false }))).toBe('ready');
  });
});

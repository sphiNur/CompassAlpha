import { describe, expect, it } from 'bun:test';
import { RESUME_WITHIN_MS, landing, type LandingInput } from '../landing';
import type { NextRoute } from '../routes';

// Roadmap P2-03: where the new interface opens.

const S = '3f2b8c1e-9a4d-4e7f-b6a5-0c1d2e3f4a5b';
const first: NextRoute = { name: 'order', storeId: S };
const receive: NextRoute = { name: 'receive', storeId: S };
const approve: NextRoute = { name: 'approve' };
const NOW = 1_800_000_000_000;

const base: LandingInput = {
  start: null,
  here: null,
  hereIsUnknown: false,
  last: null,
  owner: 'u1:o1',
  now: NOW,
  first,
  canOpen: (r) => r.name !== 'approve',
};
const left = (route: NextRoute, agoMs: number, owner = 'u1:o1') => ({
  route,
  at: NOW - agoMs,
  owner,
});

describe('landing', () => {
  it('nothing asked for: the first screen', () => {
    expect(landing(base)).toEqual({ route: first, why: 'first', refused: false });
    // The bare address of the new interface asks for nothing.
    expect(landing({ ...base, here: { name: 'home' } }).why).toBe('first');
  });

  it('a link from a notification wins over the address and the screen left last', () => {
    const got = landing({
      ...base,
      start: receive,
      here: { name: 'me' },
      last: left({ name: 'meSync' }, 1000),
    });
    expect(got).toEqual({ route: receive, why: 'start', refused: false });
  });

  it('the address the page was opened at wins over the screen left last', () => {
    const got = landing({ ...base, here: { name: 'me' }, last: left(receive, 1000) });
    expect(got).toEqual({ route: { name: 'me' }, why: 'address', refused: false });
  });

  it('back within half an hour: the screen that was left', () => {
    expect(landing({ ...base, last: left(receive, RESUME_WITHIN_MS) })).toEqual({
      route: receive,
      why: 'resume',
      refused: false,
    });
  });

  it('later than that, someone else’s, or a clock that went back: the first screen', () => {
    expect(landing({ ...base, last: left(receive, RESUME_WITHIN_MS + 1) }).why).toBe('first');
    expect(landing({ ...base, last: left(receive, 1000, 'u2:o1') }).why).toBe('first');
    expect(landing({ ...base, last: left(receive, -5000) }).why).toBe('first');
  });

  it('a screen the person may not open is skipped, and they are told', () => {
    expect(landing({ ...base, here: approve })).toEqual({
      route: first,
      why: 'first',
      refused: true,
    });
    expect(landing({ ...base, start: approve, here: { name: 'me' } })).toEqual({
      route: { name: 'me' },
      why: 'address',
      refused: true,
    });
    // A screen left last that is no longer theirs is not news to them.
    expect(landing({ ...base, last: left(approve, 1000) })).toEqual({
      route: first,
      why: 'first',
      refused: false,
    });
  });

  it('an address that names no screen: the first screen, and they are told', () => {
    expect(landing({ ...base, hereIsUnknown: true })).toEqual({
      route: first,
      why: 'first',
      refused: true,
    });
  });
});

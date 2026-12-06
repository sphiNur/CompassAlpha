import { describe, expect, test } from 'bun:test';
import { stallReason, type StretchStats } from '../stallWatch';

const calm: StretchStats = {
  visibleMs: 30_000,
  touches: 4,
  taps: 3,
  frameStalls: 0,
  maxFrameMs: 16,
  maxTimerLagMs: 20,
  transitionMs: null,
};

describe('stallReason', () => {
  test('a page in use reports nothing', () => {
    expect(stallReason(calm)).toBeNull();
    expect(stallReason({ ...calm, visibleMs: 4_000, touches: 0, taps: 0 })).toBeNull();
  });

  test('names what looks wrong, the strongest sign first', () => {
    expect(stallReason({ ...calm, transitionMs: 5_000, frameStalls: 2 })).toBe('view-transition');
    expect(stallReason({ ...calm, transitionSkipped: 'tabs' })).toBe('view-transition-skipped');
    expect(stallReason({ ...calm, frameStalls: 1 })).toBe('no-frames');
    expect(stallReason({ ...calm, maxTimerLagMs: 4_000 })).toBe('busy');
    expect(stallReason({ ...calm, taps: 0 })).toBe('touches-without-taps');
    expect(stallReason({ ...calm, touches: 0, taps: 0 })).toBe('no-input');
  });
});

import { describe, expect, test } from 'bun:test';
import { isDeadTap, stallReason, type StretchStats, type TouchNote } from '../stallWatch';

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
    expect(stallReason({ ...calm, deadTaps: 2, taps: 0 })).toBe('dead-taps');
    expect(stallReason({ ...calm, deadTaps: 1 })).toBeNull();
    expect(stallReason({ ...calm, taps: 0 })).toBe('touches-without-taps');
    expect(stallReason({ ...calm, touches: 0, taps: 0 })).toBe('no-input');
  });
});

describe('isDeadTap', () => {
  const tap: TouchNote = {
    at: 1_200,
    on: 'button.press',
    control: true,
    end: 'up',
    ms: 90,
    moved: 2,
    click: false,
  };

  test('a short still press on a control that no click followed', () => {
    expect(isDeadTap(tap)).toBe(true);
  });

  test('not a tap that was answered, a scroll, a long press, or a touch on plain text', () => {
    expect(isDeadTap({ ...tap, click: true })).toBe(false);
    expect(isDeadTap({ ...tap, moved: 40 })).toBe(false);
    expect(isDeadTap({ ...tap, ms: 1_500 })).toBe(false);
    expect(isDeadTap({ ...tap, control: false })).toBe(false);
  });

  test('not a touch the system took, or one that never ended', () => {
    expect(isDeadTap({ ...tap, end: 'cancel' })).toBe(false);
    expect(isDeadTap({ ...tap, end: null, ms: null })).toBe(false);
  });
});

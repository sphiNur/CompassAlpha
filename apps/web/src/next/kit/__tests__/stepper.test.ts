import { describe, expect, it } from 'bun:test';
import { canStep, clampQty, stepQty } from '../stepper';

describe('stepQty', () => {
  const kg = { step: 0.5, min: 0 };
  const piece = { step: 1, min: 0, max: 10 };

  it('one step up and down', () => {
    expect(stepQty(5, 1, kg)).toBe(5.5);
    expect(stepQty(5, -1, kg)).toBe(4.5);
    expect(stepQty(3, 1, piece)).toBe(4);
  });

  it('has no float noise', () => {
    let v = 0;
    for (let i = 0; i < 3; i++) v = stepQty(v, 1, { step: 0.1, min: 0 });
    expect(v).toBe(0.3);
    expect(stepQty(0.7, 1, { step: 0.1, min: 0 })).toBe(0.8);
  });

  it('a value between two steps goes to the next step, not past it', () => {
    expect(stepQty(7.7, 1, kg)).toBe(8);
    expect(stepQty(7.7, -1, kg)).toBe(7.5);
    expect(stepQty(0.2, -1, kg)).toBe(0);
  });

  it('stops at the limits', () => {
    expect(stepQty(0, -1, kg)).toBe(0);
    expect(stepQty(10, 1, piece)).toBe(10);
    expect(stepQty(9.5, 1, piece)).toBe(10);
    expect(canStep(0, -1, kg)).toBe(false);
    expect(canStep(0, 1, kg)).toBe(true);
    expect(canStep(10, 1, piece)).toBe(false);
  });

  it('clampQty keeps three decimals and the limits', () => {
    expect(clampQty(1.23456, { min: 0 })).toBe(1.235);
    expect(clampQty(-2, { min: 0 })).toBe(0);
    expect(clampQty(12, { min: 0, max: 10 })).toBe(10);
    expect(clampQty(Number.NaN, { min: 0 })).toBe(0);
  });
});

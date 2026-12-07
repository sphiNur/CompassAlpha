/**
 * The arithmetic of the quantity stepper (roadmap P2-04): in whole
 * thousandths, as quantities have three decimals at most and 0.1 + 0.2
 * is not 0.3 in floats.
 */

const toThousandths = (n: number) => Math.round(n * 1000);

export interface StepRule {
  step: number;
  min: number;
  max?: number;
}

/** Inside the limits, on three decimals. */
export function clampQty(value: number, rule: Pick<StepRule, 'min' | 'max'>): number {
  if (!Number.isFinite(value)) return rule.min;
  let t = toThousandths(value);
  t = Math.max(t, toThousandths(rule.min));
  if (rule.max !== undefined) t = Math.min(t, toThousandths(rule.max));
  return t / 1000;
}

/**
 * One step up or down. A value between two steps (7.7 with a step of
 * 0.5, typed or weighed) goes to the next step in that direction, not
 * past it: 7.7 → 8 → 8.5, and down 7.7 → 7.5.
 */
export function stepQty(value: number, direction: 1 | -1, rule: StepRule): number {
  const step = Math.max(1, toThousandths(rule.step));
  const t = toThousandths(value);
  const next =
    direction > 0 ? Math.floor(t / step) * step + step : Math.ceil(t / step) * step - step;
  return clampQty(next / 1000, rule);
}

/** Can it still go that way? */
export function canStep(value: number, direction: 1 | -1, rule: StepRule): boolean {
  return stepQty(value, direction, rule) !== clampQty(value, rule);
}

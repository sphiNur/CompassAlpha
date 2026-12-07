/**
 * Minus, the quantity, plus (roadmap P2-04, design 06 §7).
 *
 * The keys are 48 px: this is used with one hand, at the market too. A
 * tap is one step; holding a key goes on stepping. A tap on the number
 * opens it for typing; what is typed is kept as typed and read, when
 * the field is left, the way the language writes decimals.
 *
 * A key acts on the tap, not on the touch: a finger that lands on a key
 * to scroll the list changes nothing.
 */
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { cn, readDecimalText } from '@compass/ui';
import { qtyText } from './number';
import { canStep, clampQty, stepQty, type StepRule } from './stepper';
import { useWords } from './words';

/** How long a key is held before it starts to repeat, and how fast it then goes. */
const HOLD_MS = 450;
const REPEAT_MS = 90;

export interface QtyStepperProps {
  value: number;
  /** One step: 0.5 for what is weighed, 1 for what is counted. */
  step?: number;
  min?: number;
  max?: number;
  /** The unit as the person reads it, after the number. */
  unit?: string;
  /** What is counted, for a screen reader: the product's name. */
  label: string;
  disabled?: boolean;
  onChange(next: number): void;
  className?: string;
}

/** One step per tap; held, a step every REPEAT_MS. */
function useKey(act: () => void, enabled: boolean) {
  const latest = useRef(act);
  latest.current = act;
  const timers = useRef<{
    wait?: ReturnType<typeof setTimeout>;
    go?: ReturnType<typeof setInterval>;
  }>({});
  const repeated = useRef(false);
  const stop = () => {
    clearTimeout(timers.current.wait);
    clearInterval(timers.current.go);
    timers.current = {};
  };
  useEffect(() => stop, []);
  useEffect(() => {
    if (!enabled) stop();
  }, [enabled]);
  return {
    onPointerDown: (e: PointerEvent) => {
      if (!enabled || e.button > 0) return;
      stop();
      repeated.current = false;
      timers.current.wait = setTimeout(() => {
        repeated.current = true;
        latest.current();
        timers.current.go = setInterval(() => latest.current(), REPEAT_MS);
      }, HOLD_MS);
    },
    onPointerUp: stop,
    onPointerLeave: stop,
    onPointerCancel: stop,
    onClick: () => {
      stop();
      // The release after a hold is not one more step.
      if (repeated.current) repeated.current = false;
      else if (enabled) latest.current();
    },
  };
}

const KEY =
  'press flex h-key w-key flex-none items-center justify-center rounded-full border border-[var(--c-field-border)] bg-[var(--c-surface)] text-[var(--c-fg)] active:bg-[var(--c-surface-2)] disabled:opacity-40';

function Sign({ plus }: { plus?: boolean }) {
  return (
    <svg
      width={20}
      height={20}
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.25}
      strokeLinecap="round"
      aria-hidden
    >
      <path d={plus ? 'M10 4v12M4 10h12' : 'M4 10h12'} />
    </svg>
  );
}

export function QtyStepper(props: QtyStepperProps) {
  const words = useWords();
  const rule: StepRule = { step: props.step ?? 1, min: props.min ?? 0, max: props.max };
  const { value, disabled = false, onChange } = props;
  const [draft, setDraft] = useState<string | null>(null);
  const less = useKey(
    () => onChange(stepQty(value, -1, rule)),
    !disabled && canStep(value, -1, rule),
  );
  const more = useKey(
    () => onChange(stepQty(value, 1, rule)),
    !disabled && canStep(value, 1, rule),
  );

  const shown = qtyText(words.locale, value) ?? '0';
  const commit = () => {
    if (draft === null) return;
    const read = readDecimalText(draft);
    setDraft(null);
    if (!read.ok || read.value === '') return;
    const next = clampQty(Number(read.value), rule);
    if (next !== value) onChange(next);
  };
  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') e.currentTarget.blur();
    if (e.key === 'Escape') setDraft(null);
  };

  return (
    <div
      data-testid="qty-stepper"
      role="group"
      aria-label={words.t('next.kit.qtyOf', { name: props.label })}
      className={cn('flex items-center gap-1', props.className)}
    >
      <button
        type="button"
        data-testid="qty-less"
        aria-label={words.t('next.kit.less', { name: props.label })}
        disabled={disabled || !canStep(value, -1, rule)}
        className={KEY}
        {...less}
      >
        <Sign />
      </button>
      {draft === null ? (
        <button
          type="button"
          data-testid="qty-value"
          disabled={disabled}
          onClick={() => setDraft(shown)}
          className="flex h-key min-w-14 items-center justify-center rounded-lg px-1 text-num font-semibold tabular-nums active:bg-[var(--c-surface-2)]"
        >
          <span className="inline-flex items-baseline gap-1 whitespace-nowrap">
            {shown}
            {props.unit ? (
              <span className="text-sub font-normal text-[var(--c-fg-muted)]">{props.unit}</span>
            ) : null}
          </span>
        </button>
      ) : (
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          data-testid="qty-input"
          aria-label={words.t('next.kit.qtyOf', { name: props.label })}
          aria-invalid={!readDecimalText(draft).ok || undefined}
          inputMode="decimal"
          enterKeyHint="done"
          autoFocus
          onFocus={(e) => e.currentTarget.select()}
          onBlur={commit}
          onKeyDown={onKeyDown}
          className="h-key w-20 rounded-lg border border-[var(--c-field-border)] bg-[var(--c-surface)] px-1 text-center text-num font-semibold tabular-nums text-[var(--c-fg)] outline-none focus:border-[var(--c-action)]"
        />
      )}
      <button
        type="button"
        data-testid="qty-more"
        aria-label={words.t('next.kit.more', { name: props.label })}
        disabled={disabled || !canStep(value, 1, rule)}
        className={KEY}
        {...more}
      >
        <Sign plus />
      </button>
    </div>
  );
}

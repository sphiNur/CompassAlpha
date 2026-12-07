/**
 * An amount of money and a quantity, the only two ways the new interface
 * draws a number (roadmap P2-04, design 06 §5). Digits are of one width,
 * so a column of them lines up; the unit follows in the smaller size.
 *
 * `<Money>` with nothing to show draws a dash, never 0: the reader may
 * not see amounts for that store, and the server sent none.
 */
import { cn } from '@compass/ui';
import { moneyText, qtyText } from './number';
import { useWords } from './words';

const SIZES = {
  hero: 'text-hero',
  num: 'text-num',
  body: 'text-body',
  sub: 'text-sub',
} as const;

export interface NumberProps {
  /** The size of the digits; `num` in a row, `hero` for the one figure of a screen. */
  size?: keyof typeof SIZES;
  /** What follows the digits: a currency code, a unit as the person reads it. */
  unit?: string;
  className?: string;
}

function Figure(props: NumberProps & { text: string; testId: string }) {
  return (
    <span
      data-testid={props.testId}
      className={cn('whitespace-nowrap tabular-nums', SIZES[props.size ?? 'num'], props.className)}
    >
      {props.text}
      {props.unit ? (
        <span className="ms-1 text-sub font-normal text-[var(--c-fg-muted)]">{props.unit}</span>
      ) : null}
    </span>
  );
}

function Nothing({ label, size }: { label: string; size?: keyof typeof SIZES }) {
  return (
    <span className={cn('text-[var(--c-fg-muted)]', SIZES[size ?? 'num'])}>
      <span aria-hidden>—</span>
      <span className="sr-only">{label}</span>
    </span>
  );
}

export function Money(props: NumberProps & { amount: string | number | null | undefined }) {
  const words = useWords();
  const text = moneyText(words.locale, props.amount);
  if (text === null) return <Nothing label={words.t('next.kit.noAmount')} size={props.size} />;
  return <Figure {...props} text={text} testId="money" />;
}

export function Qty(props: NumberProps & { value: string | number | null | undefined }) {
  const words = useWords();
  const text = qtyText(words.locale, props.value);
  if (text === null) return <Nothing label={words.t('next.kit.noQty')} size={props.size} />;
  return <Figure {...props} text={text} testId="qty" />;
}

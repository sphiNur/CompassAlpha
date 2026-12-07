/**
 * One of a few (roadmap P2-05): the language, light or dark. Rows of the
 * usual height with a tick on the chosen one; to a screen reader, a
 * group of radio buttons.
 */
import { IconCheck } from '@compass/ui';

export interface Choice<V extends string> {
  value: V;
  label: string;
  /** The language the label is written in, when not the interface's. */
  lang?: string;
  hint?: string;
}

export interface ChoicesProps<V extends string> {
  /** What is chosen here, for a screen reader. */
  label: string;
  value: V;
  options: ReadonlyArray<Choice<V>>;
  onChange(next: V): void;
  disabled?: boolean;
  /** `<testId>-<value>` names each row for a test. */
  testId: string;
}

export function Choices<V extends string>(props: ChoicesProps<V>) {
  return (
    <div role="radiogroup" aria-label={props.label} data-testid={props.testId}>
      {props.options.map((option) => {
        const chosen = option.value === props.value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={chosen}
            data-testid={`${props.testId}-${option.value}`}
            disabled={props.disabled}
            onClick={() => {
              if (!chosen) props.onChange(option.value);
            }}
            className="flex min-h-row w-full items-center gap-3 px-page text-start active:bg-[var(--c-surface-2)] disabled:opacity-50"
          >
            <span className="flex min-w-0 flex-1 flex-col py-2">
              <span lang={option.lang} className="text-body text-[var(--c-fg)]">
                {option.label}
              </span>
              {option.hint ? (
                <span className="text-sub text-[var(--c-fg-muted)]">{option.hint}</span>
              ) : null}
            </span>
            {chosen ? <IconCheck size={20} className="flex-none text-[var(--c-action)]" /> : null}
          </button>
        );
      })}
    </div>
  );
}

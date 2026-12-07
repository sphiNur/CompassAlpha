/**
 * The components of the new interface, drawn and tapped (roadmap P2-04).
 * A page test: `pnpm test:pages`.
 */
import { beforeAll, describe, expect, it, mock } from 'bun:test';
import { useState } from 'react';
import * as rtl from '@testing-library/react';
import { loadCatalog, type Locale } from '@compass/i18n';
import { setDecimalLocale } from '@compass/ui';
import {
  EmptyNote,
  ErrorNote,
  Flag,
  LoadingRows,
  Money,
  OfflineNote,
  Qty,
  QtyStepper,
  Row,
  SyncChip,
  WordsIn,
  type QtyStepperProps,
} from '..';

beforeAll(async () => {
  await Promise.all((['en', 'ru', 'zh', 'uz'] satisfies Locale[]).map(loadCatalog));
});

function draw(ui: React.ReactNode, locale: Locale = 'en') {
  const view = rtl.render(<WordsIn locale={locale}>{ui}</WordsIn>);
  const q = (id: string) => view.container.querySelector<HTMLElement>(`[data-testid="${id}"]`);
  return { ...view, q };
}
const wait = (ms: number) => rtl.act(() => new Promise<void>((done) => setTimeout(done, ms)));

describe('Money and Qty', () => {
  it('write a number the way the language does, with its unit', () => {
    const ru = draw(<Money amount="1234567.5" unit="UZS" />, 'ru');
    expect(ru.q('money')?.textContent).toBe('1 234 567,50UZS');
    ru.unmount();
    const zh = draw(<Qty value="7.700" unit="kg" />, 'zh');
    expect(zh.q('qty')?.textContent).toBe('7.7kg');
  });

  it('an amount the reader may not see is a dash with its reason, never 0', () => {
    const { q, container } = draw(<Money amount={null} />);
    expect(q('money')).toBeNull();
    expect(container.textContent).toBe('—Amount not shown');
    expect(container.querySelector('[aria-hidden]')?.textContent).toBe('—');
  });
});

describe('Row', () => {
  it('shows the name, the second name, the detail, the flags and the number', () => {
    const { q } = draw(
      <Row
        title="Beef"
        secondTitle="Mol goʻshti"
        detail="last 8 kg"
        flags={<Flag tone="warn">2.3 kg more</Flag>}
        end={<Qty value={10.3} unit="kg" />}
      />,
    );
    expect(q('row')?.textContent).toBe('BeefMol goʻshtilast 8 kg2.3 kg more10.3kg');
    expect(q('row-open')).toBeNull();
    expect(q('flag')?.tagName).toBe('SPAN');
  });

  it('with a tap, the name is a button and what is on the right stays beside it', () => {
    const open = mock(() => {});
    const less = mock((_n: number) => {});
    const { q } = draw(
      <Row
        title="Beef"
        onClick={open}
        end={<QtyStepper label="Beef" value={2} onChange={less} />}
      />,
    );
    const button = q('row-open')!;
    expect(button.tagName).toBe('BUTTON');
    expect(button.contains(q('qty-stepper'))).toBe(false);
    rtl.fireEvent.click(button);
    expect(open).toHaveBeenCalledTimes(1);
    rtl.fireEvent.click(q('qty-less')!);
    expect(less).toHaveBeenCalledWith(1);
    expect(open).toHaveBeenCalledTimes(1);
  });
});

describe('QtyStepper', () => {
  function Stepper(props: Partial<QtyStepperProps> & { seen?: (n: number) => void }) {
    const [value, setValue] = useState(props.value ?? 7.5);
    return (
      <QtyStepper
        label="Говядина"
        step={0.5}
        unit="кг"
        {...props}
        value={value}
        onChange={(next) => {
          props.seen?.(next);
          setValue(next);
        }}
      />
    );
  }

  it('a tap is one step; the keys say what they do and of what', () => {
    const { q } = draw(<Stepper />, 'ru');
    expect(q('qty-value')?.textContent).toBe('7,5кг');
    expect(q('qty-more')?.getAttribute('aria-label')).toBe('Больше: Говядина');
    expect(q('qty-less')?.getAttribute('aria-label')).toBe('Меньше: Говядина');
    rtl.fireEvent.click(q('qty-more')!);
    expect(q('qty-value')?.textContent).toBe('8кг');
    rtl.fireEvent.click(q('qty-less')!);
    rtl.fireEvent.click(q('qty-less')!);
    expect(q('qty-value')?.textContent).toBe('7кг');
  });

  it('stops at the limits, and the key that cannot go on is off', () => {
    const seen = mock((_n: number) => {});
    const { q } = draw(<Stepper value={0.5} max={1} seen={seen} />, 'ru');
    rtl.fireEvent.click(q('qty-less')!);
    expect(q('qty-value')?.textContent).toBe('0кг');
    expect((q('qty-less') as HTMLButtonElement).disabled).toBe(true);
    rtl.fireEvent.click(q('qty-less')!);
    expect(seen).toHaveBeenCalledTimes(1);
    rtl.fireEvent.click(q('qty-more')!);
    rtl.fireEvent.click(q('qty-more')!);
    expect(q('qty-value')?.textContent).toBe('1кг');
    expect((q('qty-more') as HTMLButtonElement).disabled).toBe(true);
  });

  it('a held key goes on stepping, and letting go is not one more step', async () => {
    const seen = mock((_n: number) => {});
    const { q } = draw(<Stepper value={0} seen={seen} />, 'ru');
    const more = q('qty-more')!;
    rtl.fireEvent.pointerDown(more, { button: 0 });
    await wait(450 + 90 * 3 + 40);
    rtl.fireEvent.pointerUp(more);
    const steps = seen.mock.calls.length;
    expect(steps).toBeGreaterThanOrEqual(3);
    rtl.fireEvent.click(more);
    await wait(150);
    expect(seen.mock.calls.length).toBe(steps);
    // The next tap is a step again.
    rtl.fireEvent.pointerDown(more, { button: 0 });
    rtl.fireEvent.pointerUp(more);
    rtl.fireEvent.click(more);
    expect(seen.mock.calls.length).toBe(steps + 1);
  });

  it('a finger that leaves the key stops it', async () => {
    const seen = mock((_n: number) => {});
    const { q } = draw(<Stepper value={0} seen={seen} />, 'ru');
    rtl.fireEvent.pointerDown(q('qty-more')!, { button: 0 });
    rtl.fireEvent.pointerCancel(q('qty-more')!);
    await wait(600);
    expect(seen).not.toHaveBeenCalled();
  });

  it('a tap on the number opens it for typing, read the way the language writes', () => {
    setDecimalLocale('ru');
    try {
      const seen = mock((_n: number) => {});
      const { q } = draw(<Stepper seen={seen} max={20} />, 'ru');
      rtl.fireEvent.click(q('qty-value')!);
      const input = q('qty-input') as HTMLInputElement;
      expect(input.value).toBe('7,5');
      expect(input.getAttribute('inputmode')).toBe('decimal');
      rtl.fireEvent.change(input, { target: { value: '8,25' } });
      rtl.fireEvent.blur(input);
      expect(seen).toHaveBeenLastCalledWith(8.25);
      expect(q('qty-input')).toBeNull();
      expect(q('qty-value')?.textContent).toBe('8,25кг');

      // More than the limit is the limit; text that is no number changes nothing.
      rtl.fireEvent.click(q('qty-value')!);
      rtl.fireEvent.change(q('qty-input')!, { target: { value: '99' } });
      rtl.fireEvent.blur(q('qty-input')!);
      expect(seen).toHaveBeenLastCalledWith(20);
      rtl.fireEvent.click(q('qty-value')!);
      rtl.fireEvent.change(q('qty-input')!, { target: { value: 'много' } });
      expect(q('qty-input')?.getAttribute('aria-invalid')).toBe('true');
      rtl.fireEvent.blur(q('qty-input')!);
      expect(seen).toHaveBeenCalledTimes(2);
      expect(q('qty-value')?.textContent).toBe('20кг');
    } finally {
      setDecimalLocale(null);
    }
  });

  it('disabled, nothing can be tapped', () => {
    const seen = mock((_n: number) => {});
    const { q } = draw(<Stepper disabled seen={seen} />, 'ru');
    for (const id of ['qty-less', 'qty-more', 'qty-value']) {
      expect((q(id) as HTMLButtonElement).disabled).toBe(true);
    }
  });
});

describe('Flag and SyncChip', () => {
  it('a flag that opens its reason is a button', () => {
    const open = mock(() => {});
    const { q } = draw(
      <Flag tone="danger" onClick={open}>
        Not bought
      </Flag>,
    );
    expect(q('flag')?.tagName).toBe('BUTTON');
    expect(q('flag')?.dataset.tone).toBe('danger');
    rtl.fireEvent.click(q('flag')!);
    expect(open).toHaveBeenCalledTimes(1);
  });

  it('the chip is there only when something is not sent, and says which kind', () => {
    const open = mock(() => {});
    const none = draw(<SyncChip waiting={0} held={0} onClick={open} />);
    expect(none.q('next-unsynced')).toBeNull();
    none.unmount();
    const waiting = draw(<SyncChip waiting={3} held={0} onClick={open} />);
    expect(waiting.q('next-unsynced')?.textContent).toBe('3');
    expect(waiting.q('next-unsynced')?.hasAttribute('data-held')).toBe(false);
    expect(waiting.q('next-unsynced')?.getAttribute('aria-label')).toContain('3');
    waiting.unmount();
    const held = draw(<SyncChip withWords waiting={1} held={2} onClick={open} />);
    expect(held.q('next-unsynced')?.hasAttribute('data-held')).toBe(true);
    expect(held.q('next-unsynced')?.textContent).toContain('3');
    expect(held.q('next-unsynced')?.textContent?.length).toBeGreaterThan(3);
    rtl.fireEvent.click(held.q('next-unsynced')!);
    expect(open).toHaveBeenCalledTimes(1);
  });
});

describe('the four states', () => {
  it('loading draws rows, and after a while says the connection is slow', async () => {
    const retry = mock(() => {});
    const { q } = draw(<LoadingRows rows={3} slowAfterMs={30} onRetry={retry} />);
    expect(q('state-loading')?.getAttribute('aria-busy')).toBe('true');
    expect(q('state-slow')).toBeNull();
    await wait(80);
    expect(q('state-slow')?.textContent).toContain('The connection is slow');
    rtl.fireEvent.click(q('state-slow')!.querySelector('button')!);
    expect(retry).toHaveBeenCalledTimes(1);
  });

  it('empty says what will be here and offers the next step', () => {
    const { q } = draw(
      <EmptyNote title="Nothing yet" body="It appears at 21:00." action={<button>Go</button>} />,
    );
    expect(q('state-empty')?.textContent).toBe('Nothing yetIt appears at 21:00.Go');
  });

  it('offline says from when the data is', () => {
    const { q, rerender } = draw(<OfflineNote time="21:40" />, 'zh');
    expect(q('state-offline')?.textContent).toBe('没有网络 · 数据是 21:40 的');
    rerender(
      <WordsIn locale="zh">
        <OfflineNote />
      </WordsIn>,
    );
    expect(q('state-offline')?.textContent).toBe('没有网络。这是上次的数据。');
  });

  it('failed says so in a sentence, with a code to pass on and a way to try again', () => {
    const retry = mock(() => {});
    const { q } = draw(<ErrorNote code="E-4F2A" onRetry={retry} />);
    expect(q('state-error')?.getAttribute('role')).toBe('alert');
    expect(q('state-error')?.textContent).toContain('This could not be loaded.');
    expect(q('state-error')?.textContent).toContain('E-4F2A');
    rtl.fireEvent.click(q('state-error')!.querySelector('button')!);
    expect(retry).toHaveBeenCalledTimes(1);
  });
});

import { describe, expect, it } from 'bun:test';
import { readDecimalText, setDecimalLocale } from '@compass/ui';
import { moneyText, qtyText } from '../number';

// Roadmap P2-04, decision 6: numbers are written the way the language of
// the interface writes them, which is how its fields read them.

const NNBSP = ' ';

describe('moneyText', () => {
  it('groups with a comma in zh and en, with a narrow space in ru and uz', () => {
    expect(moneyText('en', '12350000')).toBe('12,350,000');
    expect(moneyText('zh', '12350000')).toBe('12,350,000');
    expect(moneyText('ru', '12350000')).toBe(`12${NNBSP}350${NNBSP}000`);
    expect(moneyText('uz', '12350000')).toBe(`12${NNBSP}350${NNBSP}000`);
  });

  it('a whole amount has no decimals; any other has both', () => {
    expect(moneyText('en', '96000.00')).toBe('96,000');
    expect(moneyText('en', '12.3')).toBe('12.30');
    expect(moneyText('ru', '12.35')).toBe('12,35');
    expect(moneyText('uz', '1234.5')).toBe(`1${NNBSP}234,50`);
  });

  it('rounds half up to the cent, as every total does', () => {
    expect(moneyText('en', '0.005')).toBe('0.01');
    expect(moneyText('en', '1.004')).toBe('1');
    expect(moneyText('en', 1.005)).toBe('1.01');
    expect(moneyText('en', '999.995')).toBe('1,000');
  });

  it('small, zero and negative', () => {
    expect(moneyText('en', '0')).toBe('0');
    expect(moneyText('en', 0)).toBe('0');
    expect(moneyText('en', '999')).toBe('999');
    expect(moneyText('en', '1000')).toBe('1,000');
    expect(moneyText('ru', '-1500.5')).toBe(`-1${NNBSP}500,50`);
    expect(moneyText('en', '-0.001')).toBe('0');
  });

  it('nothing to show is null, not 0', () => {
    for (const none of [null, undefined, '', '—', 'abc', Number.NaN, 1e21]) {
      expect(moneyText('en', none)).toBeNull();
    }
  });

  it('a large amount keeps every digit', () => {
    expect(moneyText('en', '999999999999.99')).toBe('999,999,999,999.99');
  });
});

describe('qtyText', () => {
  it('up to three decimals, without trailing zeros', () => {
    expect(qtyText('en', '7.700')).toBe('7.7');
    expect(qtyText('en', '5.000')).toBe('5');
    expect(qtyText('en', '0.050')).toBe('0.05');
    expect(qtyText('en', '8.949')).toBe('8.949');
    expect(qtyText('en', 0.5)).toBe('0.5');
  });

  it('the decimal mark and the grouping follow the language', () => {
    expect(qtyText('ru', '7.7')).toBe('7,7');
    expect(qtyText('uz', '1200.25')).toBe(`1${NNBSP}200,25`);
    expect(qtyText('zh', '1200.25')).toBe('1,200.25');
  });

  it('a fourth decimal is rounded half up', () => {
    expect(qtyText('en', '1.2345')).toBe('1.235');
    expect(qtyText('en', '1.2344')).toBe('1.234');
    expect(qtyText('en', '0.9995')).toBe('1');
  });

  it('nothing to show is null', () => {
    expect(qtyText('en', null)).toBeNull();
    expect(qtyText('en', '')).toBeNull();
    expect(qtyText('en', 'two')).toBeNull();
  });
});

describe('what is written can be typed back', () => {
  // The fields of the interface read a number per language (packages/ui
  // decimalText). What a screen shows must mean the same when typed.
  for (const locale of ['zh', 'en', 'ru', 'uz'] as const) {
    it(locale, () => {
      setDecimalLocale(locale);
      try {
        for (const value of ['1200', '1.2', '12350000', '1234.5', '0.05']) {
          const shown = qtyText(locale, value)!;
          const read = readDecimalText(shown);
          expect({ value, shown, ok: read.ok }).toEqual({ value, shown, ok: true });
          if (read.ok) expect(Number(read.value)).toBe(Number(value));
        }
      } finally {
        setDecimalLocale(null);
      }
    });
  }
});

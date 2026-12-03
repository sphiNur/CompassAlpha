import { describe, expect, test } from 'bun:test';
import { boughtDiffers, overbuyOf } from '../overbuy';

const bought = (plannedQty: string, purchasedQty: string, status = 'purchased') => ({
  status,
  plannedQty,
  purchasedQty,
});

describe('overbuyOf', () => {
  test('well over the order, and the part over it costs enough', () => {
    // 10.3 kg for 5 ordered, at 60 000 a kg.
    expect(overbuyOf(bought('5', '10.3'), 618_000, 'UZS')).toEqual({
      extraMilli: 5300n,
      extraAmount: 318_000,
    });
  });

  test('exactly ten percent over is not over', () => {
    expect(overbuyOf(bought('5', '5.5'), 5_500_000, 'UZS')).toBeNull();
    expect(overbuyOf(bought('5', '5.501'), 5_501_000, 'UZS')).not.toBeNull();
  });

  test('over by quantity, but what is over costs little', () => {
    // 3 pieces for 2 ordered at 10 000 each: 10 000 over.
    expect(overbuyOf(bought('2', '3'), 30_000, 'UZS')).toBeNull();
    // The same at 50 000 each: exactly the floor counts.
    expect(overbuyOf(bought('2', '3'), 150_000, 'UZS')).toEqual({
      extraMilli: 1000n,
      extraAmount: 50_000,
    });
  });

  test('a row the purchaser added has no order to be over', () => {
    expect(overbuyOf(bought('0', '4'), 400_000, 'UZS')).toBeNull();
    expect(
      overbuyOf({ status: 'purchased', plannedQty: null, purchasedQty: '4' }, 1, 'UZS'),
    ).toBeNull();
  });

  test('bought as ordered, or less', () => {
    expect(overbuyOf(bought('5', '5'), 500_000, 'UZS')).toBeNull();
    expect(overbuyOf(bought('5', '3'), 300_000, 'UZS')).toBeNull();
  });

  test('only a bought row', () => {
    expect(overbuyOf(bought('5', '10', 'pending'), 600_000, 'UZS')).toBeNull();
    expect(overbuyOf(bought('5', '10', 'unavailable'), 600_000, 'UZS')).toBeNull();
  });

  test('without an amount the quantity decides', () => {
    expect(overbuyOf(bought('2', '3'), null, 'UZS')).toEqual({
      extraMilli: 1000n,
      extraAmount: null,
    });
    expect(overbuyOf(bought('2', '2.1'), null, 'UZS')).toBeNull();
  });

  test('a currency without a floor is judged by the quantity', () => {
    expect(overbuyOf(bought('2', '3'), 3, 'USD')).toEqual({ extraMilli: 1000n, extraAmount: 1 });
  });

  test('the amount over is the line’s share, to the cent', () => {
    // 1 ordered, 1.333 bought, line 1 000 000: 333/1333 of it.
    expect(overbuyOf(bought('1', '1.333'), 1_000_000, 'UZS')?.extraAmount).toBe(249_812.45);
  });
});

describe('boughtDiffers', () => {
  test('either way, for a bought row with an order', () => {
    expect(boughtDiffers(bought('5', '10.3'))).toBe(true);
    expect(boughtDiffers(bought('5', '3'))).toBe(true);
    expect(boughtDiffers(bought('5', '5.000'))).toBe(false);
    expect(boughtDiffers(bought('0', '4'))).toBe(false);
    expect(boughtDiffers(bought('5', '10', 'pending'))).toBe(false);
  });
});

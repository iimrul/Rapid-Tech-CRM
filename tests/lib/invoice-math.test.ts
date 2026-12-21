import { describe, expect, it } from 'vitest';
import { invoiceTotals, lineAmount, parseQuantity, formatQuantity } from '@/lib/invoice-math';
import { MAX_MONEY_MINOR } from '@/lib/money';

describe('a line', () => {
  it('is its quantity times its price, rounded half up to the cent', () => {
    // 1.5 × 0.99 = 1.485, which rounds up to 1.49.
    expect(lineAmount(1500, 99)).toBe(149);
    // 3 × 33.33 is exact.
    expect(lineAmount(3000, 3333)).toBe(9999);
    // 0.333 × 0.01 = 0.00333: less than half a cent.
    expect(lineAmount(333, 1)).toBe(0);
    // 0.5 × 0.01 = 0.005: exactly half a cent goes up.
    expect(lineAmount(500, 1)).toBe(1);
  });

  it('is exact at the largest amount', () => {
    expect(lineAmount(1000, MAX_MONEY_MINOR)).toBe(MAX_MONEY_MINOR);
  });
});

describe('the totals', () => {
  it('add the lines, take off the discount and add tax on what is left', () => {
    const lines = [
      { quantity: 2000, unitPrice: 50000 },
      { quantity: 1000, unitPrice: 25000 },
    ];
    // 1,250.00 − 250.00 = 1,000.00; 7.5 % of it is 75.00.
    expect(invoiceTotals(lines, 25000, 750)).toEqual({
      subtotal: 125000,
      discount: 25000,
      tax: 7500,
      total: 107500,
    });
  });

  it('round the tax half up to the cent', () => {
    // 10.01 × 5 % = 0.5005, which rounds to 0.50; 10.10 × 5 % = 0.505, which rounds up to 0.51.
    expect(invoiceTotals([{ quantity: 1000, unitPrice: 1001 }], 0, 500).tax).toBe(50);
    expect(invoiceTotals([{ quantity: 1000, unitPrice: 1010 }], 0, 500).tax).toBe(51);
  });

  it('come to nothing when the discount is the whole subtotal', () => {
    expect(invoiceTotals([{ quantity: 1000, unitPrice: 9900 }], 9900, 1500)).toEqual({
      subtotal: 9900,
      discount: 9900,
      tax: 0,
      total: 0,
    });
  });

  it('are nothing for no lines', () => {
    expect(invoiceTotals([], 0, 750)).toEqual({ subtotal: 0, discount: 0, tax: 0, total: 0 });
  });
});

describe('a quantity as typed', () => {
  it('is kept in thousandths', () => {
    expect(parseQuantity('1')).toBe(1000);
    expect(parseQuantity(' 2.5 ')).toBe(2500);
    expect(parseQuantity('0.001')).toBe(1);
    expect(parseQuantity('1000000')).toBe(1_000_000_000);
  });

  it('is refused when it is not a positive number with at most three decimals', () => {
    for (const typed of ['', '0', '0.000', '-1', '1.2345', 'two', '1,5', '1000000.001']) {
      expect(parseQuantity(typed), typed).toBeNull();
    }
  });

  it('is written back without trailing zeros', () => {
    expect(formatQuantity(1000)).toBe('1');
    expect(formatQuantity(2500)).toBe('2.5');
    expect(formatQuantity(1)).toBe('0.001');
    expect(formatQuantity(1_000_000_000)).toBe('1000000');
  });
});

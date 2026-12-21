import { expect, it } from 'vitest';
import { formatAmount } from '@/lib/currency';

it('an amount is written with the currency symbol, else its code, else alone', () => {
  expect(formatAmount(150000, { code: 'BDT', symbol: '৳' })).toBe('৳1,500.00');
  expect(formatAmount(150000, { code: 'BDT', symbol: null })).toBe('BDT 1,500.00');
  expect(formatAmount(150000, { code: null, symbol: null })).toBe('1,500.00');
  expect(formatAmount(5, { code: 'USD', symbol: '$' })).toBe('$0.05');
});

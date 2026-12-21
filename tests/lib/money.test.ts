import { expect, it } from 'vitest';
import { formatMoney, MAX_MONEY_MINOR, moneyToMinor } from '@/lib/money';

it('reads an amount into whole minor units', () => {
  expect(moneyToMinor('1500')).toBe(150000);
  expect(moneyToMinor(' 1,500.50 ')).toBe(150050);
  expect(moneyToMinor('12.5')).toBe(1250);
  expect(moneyToMinor('0')).toBe(0);
  expect(moneyToMinor('99,999,999,999.99')).toBe(MAX_MONEY_MINOR);
});

it('never drifts by rounding', () => {
  expect(moneyToMinor('0.29')).toBe(29); // 0.29 * 100 is 28.999… as a float
  expect(moneyToMinor('1.15')).toBe(115);
  expect(moneyToMinor('8642097.53')).toBe(864209753);
});

it('refuses what is not a plain amount', () => {
  for (const bad of [
    '',
    '   ',
    'abc',
    '-5',
    '12.345',
    '1.2.3',
    '1e5',
    '1,5',
    '100,000,000,000',
    '৫০০',
  ]) {
    expect(moneyToMinor(bad), bad).toBeNull();
  }
});

it('writes an amount with two decimals and thousands commas', () => {
  expect(formatMoney(150050)).toBe('1,500.50');
  expect(formatMoney(7)).toBe('0.07');
  expect(formatMoney(0)).toBe('0.00');
  expect(formatMoney(864209753)).toBe('8,642,097.53');
});

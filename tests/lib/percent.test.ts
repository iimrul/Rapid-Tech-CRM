import { expect, it } from 'vitest';
import { formatPercent, parsePercent } from '@/lib/percent';

it('a percentage is kept in hundredths of a percent', () => {
  expect(parsePercent('7.5')).toBe(750);
  expect(parsePercent('0')).toBe(0);
  expect(parsePercent('100')).toBe(10_000);
  expect(parsePercent('12.34')).toBe(1234);
  for (const typed of ['', '100.01', '7.125', '-1', 'five', '1,5']) {
    expect(parsePercent(typed), typed).toBeNull();
  }
});

it('a percentage is written back without trailing zeros', () => {
  expect(formatPercent(750)).toBe('7.5');
  expect(formatPercent(1000)).toBe('10');
  expect(formatPercent(1234)).toBe('12.34');
  expect(formatPercent(5)).toBe('0.05');
  expect(formatPercent(0)).toBe('0');
});

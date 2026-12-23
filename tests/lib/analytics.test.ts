// The periods Analytics counts by, and how one stretch of days is compared with another.

import { expect, it } from 'vitest';
import {
  changeOf, changeSpoken, changeText, monthsBack, periodOf, sameDaysLastMonth, thisMonthSoFar, weeksBack,
} from '@/lib/analytics';

it('the period is 3, 6 or 12 months, and anything else is 6', () => {
  expect(periodOf('3')).toBe(3);
  expect(periodOf('12')).toBe(12);
  for (const other of [undefined, '', '6', '0', '7', 'abc', '3.5', '-3', ' 12']) expect(periodOf(other)).toBe(6);
});

it('the months of a period end with this month so far', () => {
  expect(monthsBack('2026-12-23', 3)).toEqual([
    { key: '2026-10', from: '2026-10-01', to: '2026-10-31', label: 'Oct' },
    { key: '2026-11', from: '2026-11-01', to: '2026-11-30', label: 'Nov' },
    { key: '2026-12', from: '2026-12-01', to: '2026-12-23', label: 'Dec' },
  ]);
  expect(monthsBack('2028-03-05', 3).map(({ key, to }) => [key, to])).toEqual([
    ['2028-01', '2028-01-31'],
    ['2028-02', '2028-02-29'],
    ['2028-03', '2028-03-05'],
  ]);
  expect(monthsBack('2027-01-10', 12)[0]).toEqual({ key: '2026-02', from: '2026-02-01', to: '2026-02-28', label: 'Feb' });
});

it('weeks are counted back from today, seven days each', () => {
  const weeks = weeksBack('2026-12-23', 12);
  expect(weeks).toHaveLength(12);
  expect(weeks.at(-1)).toEqual({ from: '2026-12-17', to: '2026-12-23', label: '17 Dec' });
  expect(weeks.at(-2)).toEqual({ from: '2026-12-10', to: '2026-12-16', label: '10 Dec' });
  expect(weeks[0]).toEqual({ from: '2026-10-01', to: '2026-10-07', label: '1 Oct' });
});

it('this month so far is set against the same days of last month', () => {
  expect(thisMonthSoFar('2026-12-23')).toEqual({ from: '2026-12-01', to: '2026-12-23' });
  expect(sameDaysLastMonth('2026-12-23')).toEqual({ from: '2026-11-01', to: '2026-11-23' });
  expect(sameDaysLastMonth('2026-12-01')).toEqual({ from: '2026-11-01', to: '2026-11-01' });
  expect(sameDaysLastMonth('2026-03-31')).toEqual({ from: '2026-02-01', to: '2026-02-28' });
  expect(sameDaysLastMonth('2028-03-30')).toEqual({ from: '2028-02-01', to: '2028-02-29' });
  expect(sameDaysLastMonth('2027-01-15')).toEqual({ from: '2026-12-01', to: '2026-12-15' });
});

it('a change is a percentage, or a plain difference when there was nothing before', () => {
  expect(changeOf(112, 100)).toEqual({ direction: 'up', percent: 12, difference: 12 });
  expect(changeOf(92, 100)).toEqual({ direction: 'down', percent: 8, difference: -8 });
  expect(changeOf(5, 5)).toEqual({ direction: 'same', percent: 0, difference: 0 });
  expect(changeOf(4, 0)).toEqual({ direction: 'up', percent: null, difference: 4 });
  expect(changeOf(0, 0)).toEqual({ direction: 'same', percent: null, difference: 0 });
  expect(changeOf(0, 7)).toEqual({ direction: 'down', percent: 100, difference: -7 });
  expect(changeOf(1001, 1000)).toEqual({ direction: 'up', percent: 0, difference: 1 });
});

it('a change is written short, and spoken in full', () => {
  const plain = (difference: number): string => String(difference);
  expect(changeText(changeOf(112, 100), plain)).toBe('12%');
  expect(changeText(changeOf(4, 0), plain)).toBe('4');
  expect(changeText(changeOf(1001, 1000), plain)).toBe('<1%');
  expect(changeText(changeOf(5, 5), plain)).toBe('Same');
  expect(changeSpoken(changeOf(112, 100), plain)).toBe('12% more than the same days of last month');
  expect(changeSpoken(changeOf(92, 100), plain)).toBe('8% less than the same days of last month');
  expect(changeSpoken(changeOf(4, 0), plain)).toBe('4 more than the same days of last month');
  expect(changeSpoken(changeOf(5, 5), plain)).toBe('the same as the same days of last month');
});

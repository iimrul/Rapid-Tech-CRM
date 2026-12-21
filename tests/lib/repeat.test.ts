import { expect, it } from 'vitest';
import { addInterval, describeRepeat, nextDueDate } from '@/lib/repeat';

it('adds days, weeks and months on the calendar, a short month keeping its last day', () => {
  expect(addInterval('2026-12-30', 3, 'day')).toBe('2027-01-02');
  expect(addInterval('2026-12-07', 2, 'week')).toBe('2026-12-21');
  expect(addInterval('2027-01-31', 1, 'month')).toBe('2027-02-28');
  expect(addInterval('2028-01-31', 1, 'month')).toBe('2028-02-29');
  expect(addInterval('2027-01-31', 2, 'month')).toBe('2027-03-31');
  expect(addInterval('2026-11-15', 3, 'month')).toBe('2027-02-15');
});

it('finished early, the next one is one interval later', () => {
  const weekly = { anchor: '2026-12-07', every: 1, unit: 'week' } as const;
  expect(nextDueDate({ ...weekly, currentDue: '2026-12-07', today: '2026-12-05' })).toBe(
    '2026-12-14',
  );
  expect(nextDueDate({ ...weekly, currentDue: '2026-12-07', today: '2026-12-07' })).toBe(
    '2026-12-14',
  );
});

it('finished late, missed periods are skipped and the rhythm is kept', () => {
  // A Monday task finished on a Wednesday two weeks late comes back on a Monday.
  const weekly = { anchor: '2026-12-07', every: 1, unit: 'week' } as const;
  expect(nextDueDate({ ...weekly, currentDue: '2026-12-07', today: '2026-12-23' })).toBe(
    '2026-12-28',
  );
  // Landing on today is fine.
  expect(nextDueDate({ ...weekly, currentDue: '2026-12-07', today: '2026-12-21' })).toBe(
    '2026-12-21',
  );
  const everyTwoDays = { anchor: '2026-12-01', every: 2, unit: 'day' } as const;
  expect(nextDueDate({ ...everyTwoDays, currentDue: '2026-12-01', today: '2026-12-06' })).toBe(
    '2026-12-07',
  );
});

it('a monthly task on the 31st comes back on the last day of shorter months, then the 31st', () => {
  const monthly = { anchor: '2027-01-31', every: 1, unit: 'month' } as const;
  expect(nextDueDate({ ...monthly, currentDue: '2027-01-31', today: '2027-01-20' })).toBe(
    '2027-02-28',
  );
  expect(nextDueDate({ ...monthly, currentDue: '2027-02-28', today: '2027-02-28' })).toBe(
    '2027-03-31',
  );
  expect(nextDueDate({ ...monthly, currentDue: '2027-03-31', today: '2027-04-02' })).toBe(
    '2027-04-30',
  );
  const leap = { anchor: '2028-01-31', every: 1, unit: 'month' } as const;
  expect(nextDueDate({ ...leap, currentDue: '2028-01-31', today: '2028-01-31' })).toBe(
    '2028-02-29',
  );
});

it('says how often in plain words', () => {
  expect(describeRepeat(1, 'day')).toBe('Every day');
  expect(describeRepeat(3, 'day')).toBe('Every 3 days');
  expect(describeRepeat(1, 'week')).toBe('Every week');
  expect(describeRepeat(2, 'week')).toBe('Every 2 weeks');
  expect(describeRepeat(1, 'month')).toBe('Every month');
  expect(describeRepeat(6, 'month')).toBe('Every 6 months');
});

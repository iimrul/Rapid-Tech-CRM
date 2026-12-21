import { expect, it } from 'vitest';
import {
  addDays,
  DUE_GROUP_LABELS,
  DUE_GROUPS,
  dueGroup,
  formatDate,
  formatDateTime,
  isPlainDate,
  todayIn,
} from '@/lib/dates';

it('knows a real calendar day from an impossible one', () => {
  for (const good of ['2026-02-28', '2028-02-29']) expect(isPlainDate(good), good).toBe(true);
  for (const bad of [
    '2026-02-30',
    '2027-02-29',
    '2026-13-01',
    '2026-1-5',
    '21/12/2026',
    '',
    '2026-12-21T00:00',
  ]) {
    expect(isPlainDate(bad), bad).toBe(false);
  }
});

it('today follows the time zone it is asked about, not the server clock', () => {
  const instant = new Date('2026-12-21T18:30:00Z'); // 00:30 on the 22nd in Dhaka
  expect(todayIn('Asia/Dhaka', instant)).toBe('2026-12-22');
  expect(todayIn('UTC', instant)).toBe('2026-12-21');
  expect(todayIn('America/Los_Angeles', new Date('2026-12-21T05:00:00Z'))).toBe('2026-12-20');
});

it('adds days across months, years and leap days', () => {
  expect(addDays('2026-12-28', 7)).toBe('2027-01-04');
  expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
  expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
});

it('groups a due date against today', () => {
  const today = '2026-12-21';
  expect(dueGroup('2026-12-20', today)).toBe('overdue');
  expect(dueGroup('2026-12-21', today)).toBe('today');
  expect(dueGroup('2026-12-22', today)).toBe('next7');
  expect(dueGroup('2026-12-28', today)).toBe('next7');
  expect(dueGroup('2026-12-29', today)).toBe('later');
  expect(dueGroup(null, today)).toBe('none');
  expect(DUE_GROUPS.map((group) => DUE_GROUP_LABELS[group])).toEqual([
    'Overdue',
    'Today',
    'Next 7 days',
    'Later',
    'No date',
  ]);
});

it('writes a date for people', () => {
  expect(formatDate('2026-12-05')).toBe('5 Dec 2026');
  expect(formatDateTime(new Date('2026-12-21T18:30:00Z'), 'Asia/Dhaka')).toBe('22 Dec 2026, 00:30');
});

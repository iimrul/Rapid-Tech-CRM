import { addDays, formatDate } from './dates';

// The periods Analytics counts by, and how one stretch of days is compared
// with another. Plain dates only (YYYY-MM-DD), so nothing here reads a clock
// or a time zone: "today" is whatever day the caller says it is. (Safe to use
// in the browser.)

/** How many months back Analytics can look. */
export const PERIODS = [3, 6, 12] as const;
export type Period = (typeof PERIODS)[number];

/** What Analytics shows when the address names no period, or one it does not know. */
export const DEFAULT_PERIOD: Period = 6;

/** '3', '6' or '12'; anything else is 6. */
export function periodOf(value: string | undefined): Period {
  return PERIODS.find((period) => String(period) === value) ?? DEFAULT_PERIOD;
}

/** A stretch of days, both ends counted. */
export type Span = { from: string; to: string };

/** A calendar month: its key ('2026-12') and its short name ('Dec'). */
export type Month = Span & { key: string; label: string };

/** Seven days, named by the first of them ('17 Dec'). */
export type Week = Span & { label: string };

/** '17 Dec 2026' as its day and month. */
const dayAndMonth = (date: string): string => formatDate(date).split(' ').slice(0, 2).join(' ');

/** The whole month that many months before the one `today` is in. */
function monthBefore(today: string, months: number): Month {
  const [year, month] = today.split('-').map(Number);
  // Worked out on the calendar alone, as addDays does.
  const first = new Date(Date.UTC(year, month - 1 - months, 1)).toISOString().slice(0, 10);
  const last = new Date(Date.UTC(year, month - months, 0)).toISOString().slice(0, 10);
  return { key: first.slice(0, 7), from: first, to: last, label: formatDate(first).split(' ')[1] };
}

/** The last `count` months, oldest first; the last one is this month, and ends today. */
export function monthsBack(today: string, count: number): Month[] {
  return Array.from({ length: count }, (_, index) => {
    const month = monthBefore(today, count - 1 - index);
    return index === count - 1 ? { ...month, to: today } : month;
  });
}

/** The last `count` weeks of seven days, oldest first; the last one ends today. */
export function weeksBack(today: string, count: number): Week[] {
  return Array.from({ length: count }, (_, index) => {
    const to = addDays(today, -7 * (count - 1 - index));
    const from = addDays(to, -6);
    return { from, to, label: dayAndMonth(from) };
  });
}

/** From the 1st of this month to today. */
export function thisMonthSoFar(today: string): Span {
  return { from: `${today.slice(0, 7)}-01`, to: today };
}

/**
 * From the 1st of last month to the same day number as today, or to its last
 * day when last month is shorter (the 31st of March is set against all of
 * February).
 */
export function sameDaysLastMonth(today: string): Span {
  const last = monthBefore(today, 1);
  const sameDay = `${last.key}-${today.slice(8)}`;
  return { from: last.from, to: sameDay < last.to ? sameDay : last.to };
}

/**
 * How a figure stands against an earlier one. `percent` is the size of the
 * change as a share of the earlier figure, rounded, and null when there was
 * nothing earlier to take a share of.
 */
export type Change = {
  direction: 'up' | 'down' | 'same';
  percent: number | null;
  difference: number;
};

export function changeOf(now: number, before: number): Change {
  const difference = now - before;
  const direction = difference > 0 ? 'up' : difference < 0 ? 'down' : 'same';
  const percent = before === 0 ? null : Math.round((Math.abs(difference) / before) * 100);
  return { direction, percent, difference };
}

const AGAINST = 'the same days of last month';

/** The size of a change: a percentage, or the plain difference when there was nothing before. */
function sizeOf(change: Change, write: (difference: number) => string, tiny: string): string {
  if (change.percent === null) return write(Math.abs(change.difference));
  // A change too small to round to 1% is still a change.
  return change.percent === 0 ? tiny : `${change.percent}%`;
}

/**
 * A change in a few characters, beside its arrow: '12%', '<1%', the plain
 * difference when there was nothing before, or 'Same'. `write` puts a
 * difference into words (a count as it is, an amount in the currency) and is
 * given it without its sign.
 */
export function changeText(change: Change, write: (difference: number) => string): string {
  return change.direction === 'same' ? 'Same' : sizeOf(change, write, '<1%');
}

/** A change in full, for a screen reader: '12% more than the same days of last month'. */
export function changeSpoken(change: Change, write: (difference: number) => string): string {
  if (change.direction === 'same') return `the same as ${AGAINST}`;
  const size = sizeOf(change, write, 'less than 1%');
  return `${size} ${change.direction === 'up' ? 'more' : 'less'} than ${AGAINST}`;
}

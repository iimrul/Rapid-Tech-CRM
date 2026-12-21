import { addDays } from './dates';

// How a repeating task comes back: every N days, weeks or months, keeping its
// rhythm. Worked out on the calendar alone, like every other plain date.

export const REPEAT_UNITS = ['day', 'week', 'month'] as const;
export type RepeatUnit = (typeof REPEAT_UNITS)[number];
export const MAX_REPEAT_EVERY = 99;

/** The number of days in that month (month 0 is January). */
function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
}

/**
 * The plain date `every` days, weeks or months later. A month that has no
 * such day (31 February) uses its last day instead.
 */
export function addInterval(date: string, every: number, unit: RepeatUnit): string {
  if (unit === 'day') return addDays(date, every);
  if (unit === 'week') return addDays(date, every * 7);

  const [year, month, day] = date.split('-').map(Number);
  const months = month - 1 + every;
  const targetYear = year + Math.floor(months / 12);
  const targetMonth = ((months % 12) + 12) % 12;
  const targetDay = Math.min(day, daysInMonth(targetYear, targetMonth));
  return [
    String(targetYear).padStart(4, '0'),
    String(targetMonth + 1).padStart(2, '0'),
    String(targetDay).padStart(2, '0'),
  ].join('-');
}

type Rhythm = {
  /** The day the rhythm counts from: the due date when the repeat was set. */
  anchor: string;
  every: number;
  unit: RepeatUnit;
};

/**
 * When the next occurrence is due: the anchor plus whole intervals, the first
 * after the current due date that is also today or later. Finished early, that
 * is one interval on; finished late, the periods missed are skipped. Counting
 * from the anchor, not from the last due date, keeps a task on the 31st from
 * drifting to the 28th after February.
 */
export function nextDueDate({
  anchor,
  every,
  unit,
  currentDue,
  today,
}: Rhythm & { currentDue: string; today: string }): string {
  for (let times = 1; times <= 100_000; times += 1) {
    const candidate = addInterval(anchor, times * every, unit);
    if (candidate > currentDue && candidate >= today) return candidate;
  }
  throw new Error('The next due date is too far away.');
}

const UNIT_WORDS: Record<RepeatUnit, string> = { day: 'day', week: 'week', month: 'month' };

/** "Every day", "Every 2 weeks". */
export function describeRepeat(every: number, unit: RepeatUnit): string {
  return every === 1 ? `Every ${UNIT_WORDS[unit]}` : `Every ${every} ${UNIT_WORDS[unit]}s`;
}

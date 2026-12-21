// Plain dates: a day on the calendar, written YYYY-MM-DD, with no time of day
// and no time zone. Due dates, start dates and "today" are all plain dates,
// so they compare correctly as text.

const PLAIN_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** True for exactly YYYY-MM-DD naming a real calendar day (so not 30 February). */
export function isPlainDate(value: string): boolean {
  const match = PLAIN_DATE.exec(value);
  if (!match) return false;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const at = new Date(Date.UTC(year, month - 1, day));
  return at.getUTCFullYear() === year && at.getUTCMonth() === month - 1 && at.getUTCDate() === day;
}

function partsIn(timeZone: string, at: Date): Record<string, string> {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(at);
  return Object.fromEntries(parts.map((part) => [part.type, part.value]));
}

/** The calendar day it is in that time zone at that moment (now, unless given). */
export function todayIn(timeZone: string, now: Date = new Date()): string {
  const { year, month, day } = partsIn(timeZone, now);
  return `${year}-${month}-${day}`;
}

/** The plain date that many days later (or earlier, for a negative number). */
export function addDays(date: string, days: number): string {
  const [year, month, day] = date.split('-').map(Number);
  // Worked out on the calendar alone, so no clock change can move the answer.
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

export type DueGroup = 'overdue' | 'today' | 'next7' | 'later' | 'none';

/** The groups in the order they are shown. */
export const DUE_GROUPS: readonly DueGroup[] = ['overdue', 'today', 'next7', 'later', 'none'];

export const DUE_GROUP_LABELS: Record<DueGroup, string> = {
  overdue: 'Overdue',
  today: 'Today',
  next7: 'Next 7 days',
  later: 'Later',
  none: 'No date',
};

/** Where a due date falls, seen from today. */
export function dueGroup(dueDate: string | null, today: string): DueGroup {
  if (!dueDate) return 'none';
  if (dueDate < today) return 'overdue';
  if (dueDate === today) return 'today';
  return dueDate <= addDays(today, 7) ? 'next7' : 'later';
}

/** A plain date for people: "5 Dec 2026". */
export function formatDate(date: string): string {
  const [year, month, day] = date.split('-').map(Number);
  return `${day} ${MONTHS[month - 1]} ${year}`;
}

/** A moment for people, in that time zone: "22 Dec 2026, 00:30". */
export function formatDateTime(at: Date, timeZone: string): string {
  const { year, month, day, hour, minute } = partsIn(timeZone, at);
  return `${Number(day)} ${MONTHS[Number(month) - 1]} ${year}, ${hour}:${minute}`;
}

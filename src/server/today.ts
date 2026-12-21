import { env } from '@/env';
import { todayIn } from '@/lib/dates';

// "Today" and "overdue" are judged in the business's time zone, never by the
// server's or the browser's clock.

/** The business time zone: the BUSINESS_TIME_ZONE setting, or this machine's own zone. */
export function businessTimeZone(): string {
  return env.BUSINESS_TIME_ZONE ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
}

/** The calendar day it is for the business at that moment (now, unless given). */
export function businessToday(now: Date = new Date()): string {
  return todayIn(businessTimeZone(), now);
}

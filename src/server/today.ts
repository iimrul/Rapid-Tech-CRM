import { eq } from 'drizzle-orm';
import { cache } from 'react';
import { db } from '@/db';
import { settings } from '@/db/schema';
import { env } from '@/env';
import { todayIn } from '@/lib/dates';

// "Today" and "overdue" are judged in the business's time zone, never by the
// server's or the browser's clock: the zone chosen in Settings, else the
// BUSINESS_TIME_ZONE setting, else this machine's own zone.

/** The zone used while Settings names none. */
export function defaultTimeZone(): string {
  return env.BUSINESS_TIME_ZONE ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
}

// Read once for each request to the app (outside one, each call reads again).
const settingsZone = cache(async (): Promise<string | null> => {
  const [row] = await db
    .select({ timeZone: settings.timeZone })
    .from(settings)
    .where(eq(settings.id, 1));
  return row?.timeZone ?? null;
});

/** The business time zone. */
export async function businessTimeZone(): Promise<string> {
  return (await settingsZone()) ?? defaultTimeZone();
}

/** The calendar day it is for the business at that moment (now, unless given). */
export async function businessToday(now: Date = new Date()): Promise<string> {
  return todayIn(await businessTimeZone(), now);
}

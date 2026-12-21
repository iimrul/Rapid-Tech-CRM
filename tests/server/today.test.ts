import { beforeEach, expect, it } from 'vitest';
import { updateSettings } from '@/server/settings/service';
import { businessTimeZone, businessToday, defaultTimeZone } from '@/server/today';
import { resetDb } from '../helpers/db';
import { asViewer } from '../helpers/people';

beforeEach(resetDb);

// .env.test sets BUSINESS_TIME_ZONE=UTC, so the checks do not depend on the
// time zone of the PC they run on.
it('the checks use UTC as the business time zone', async () => {
  expect(defaultTimeZone()).toBe('UTC');
  expect(await businessTimeZone()).toBe('UTC');
  expect(await businessToday(new Date('2026-12-21T23:59:59Z'))).toBe('2026-12-21');
  expect(await businessToday(new Date('2026-12-22T00:00:00Z'))).toBe('2026-12-22');
});

it('today follows the Settings time zone when one is set', async () => {
  const admin = await asViewer('admin', 'boss@example.test');
  const evening = new Date('2026-12-21T20:00:00Z');
  await updateSettings(admin, { timeZone: 'Asia/Dhaka' });
  expect(await businessTimeZone()).toBe('Asia/Dhaka');
  expect(await businessToday(evening)).toBe('2026-12-22');
  await updateSettings(admin, { timeZone: 'America/New_York' });
  expect(await businessToday(evening)).toBe('2026-12-21');
  // Emptied, it goes back to the default.
  await updateSettings(admin, { timeZone: '' });
  expect(await businessTimeZone()).toBe('UTC');
});

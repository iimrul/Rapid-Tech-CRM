import { expect, it } from 'vitest';
import { businessTimeZone, businessToday } from '@/server/today';

// .env.test sets BUSINESS_TIME_ZONE=UTC, so the checks do not depend on the
// time zone of the PC they run on.
it('the checks use UTC as the business time zone', () => {
  expect(businessTimeZone()).toBe('UTC');
  expect(businessToday(new Date('2026-12-21T23:59:59Z'))).toBe('2026-12-21');
  expect(businessToday(new Date('2026-12-22T00:00:00Z'))).toBe('2026-12-22');
});

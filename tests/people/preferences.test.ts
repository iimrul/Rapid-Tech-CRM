import { beforeEach, expect, it } from 'vitest';
import type { Viewer } from '@/server/auth/viewer';
import { getMorningEmail, setMorningEmail } from '@/server/people/preferences';
import { resetDb } from '../helpers/db';
import { asViewer } from '../helpers/people';

let admin: Viewer;
let member: Viewer;

beforeEach(async () => {
  await resetDb();
  admin = await asViewer('admin', 'boss@example.test');
  member = await asViewer('member', 'staff@example.test');
});

it('a person switches their own morning email on and off', async () => {
  expect(await getMorningEmail(member)).toBe(false);
  await setMorningEmail(member, true);
  expect(await getMorningEmail(member)).toBe(true);
  // Only their own.
  expect(await getMorningEmail(admin)).toBe(false);
  await setMorningEmail(member, false);
  expect(await getMorningEmail(member)).toBe(false);
});

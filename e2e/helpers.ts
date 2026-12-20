import type { Page, Route } from '@playwright/test';
import { eq } from 'drizzle-orm';
import { db } from '@/db';
import { user } from '@/db/schema';
import { createAccount } from '@/server/people/accounts';
import { resetDb } from '../tests/helpers/db';
import { PEOPLE, type PersonKey } from './fixtures';

/** Empties crm_e2e and puts the three test people back. */
export async function reseed(): Promise<void> {
  await resetDb();
  await createAccount({ ...PEOPLE.admin, role: 'admin', mustChangePassword: false });
  await createAccount({ ...PEOPLE.member, role: 'member', mustChangePassword: false });
  await createAccount({ ...PEOPLE.newcomer, role: 'member', mustChangePassword: true });
}

/** Signs in through the real form and waits until the sign-in page is left. */
export async function signIn(page: Page, who: PersonKey): Promise<void> {
  await page.goto('/sign-in');
  await page.getByLabel('Email').fill(PEOPLE[who].email);
  await page.getByLabel('Password').fill(PEOPLE[who].password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.waitForURL((url) => !url.pathname.startsWith('/sign-in'));
}

/**
 * Switches an account off straight in the database and leaves its sessions
 * alone: what is left behind if ending them ever fails.
 */
export async function switchOffBehindTheApp(email: string): Promise<void> {
  await db.update(user).set({ active: false }).where(eq(user.email, email));
}

/**
 * From now until the returned function is called, nothing this page asks the
 * server to do gets through (as when the connection drops). Pages still load.
 */
export async function cutOffActions(page: Page): Promise<() => Promise<void>> {
  const cut = (route: Route) =>
    route.request().headers()['next-action']
      ? route.abort('connectionfailed')
      : route.continue();
  await page.route('**/*', cut);
  return () => page.unroute('**/*', cut);
}

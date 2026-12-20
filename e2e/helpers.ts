import type { Page } from '@playwright/test';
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

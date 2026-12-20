import { expect, test, type Page } from '@playwright/test';
import { PEOPLE } from './fixtures';
import { cutOffActions, reseed, signIn, switchOffBehindTheApp } from './helpers';

test.beforeEach(reseed);

/** The row of the person with this email on the Team screen. */
const rowOf = (page: Page, email: string) =>
  page.getByRole('listitem').filter({ hasText: email });

const openActions = (page: Page, name: string) =>
  page.getByRole('button', { name: `Actions for ${name}` }).click();

test('an admin adds a person, who then signs in and sets a password', async ({ page }) => {
  await signIn(page, 'admin');
  await page.goto('/team');
  await page.getByRole('button', { name: 'Add person' }).click();
  await page.getByLabel('Name').fill('Rafi Khan');
  await page.getByLabel('Email').fill('Rafi@RapidTech.test');
  await page.getByLabel('Temporary password').fill('temp-pass-123');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(page.getByText('rafi@rapidtech.test')).toBeVisible();
  // The seeded newcomer has not set a password either, so look in Rafi's row.
  await expect(
    rowOf(page, 'rafi@rapidtech.test').getByText('Has not set a password yet'),
  ).toBeVisible();
  await page.getByRole('button', { name: PEOPLE.admin.name }).click();
  await page.getByRole('menuitem', { name: 'Sign out' }).click();
  await page.getByLabel('Email').fill('rafi@rapidtech.test');
  await page.getByLabel('Password').fill('temp-pass-123');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/change-password$/);
});

test('an email already in use is refused and what was typed stays', async ({ page }) => {
  await signIn(page, 'admin');
  await page.goto('/team');
  await page.getByRole('button', { name: 'Add person' }).click();
  await page.getByLabel('Name').fill('Second Mo');
  await page.getByLabel('Email').fill(PEOPLE.member.email.toUpperCase());
  await page.getByLabel('Temporary password').fill('temp-pass-123');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(page.getByText('Someone with this email already exists.')).toBeVisible();
  await expect(page.getByLabel('Name')).toHaveValue('Second Mo');
});

test('a short temporary password is refused', async ({ page }) => {
  await signIn(page, 'admin');
  await page.goto('/team');
  await page.getByRole('button', { name: 'Add person' }).click();
  await page.getByLabel('Name').fill('Rafi Khan');
  await page.getByLabel('Email').fill('rafi@rapidtech.test');
  await page.getByLabel('Temporary password').fill('short');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(page.getByText('Use at least 8 characters.')).toBeVisible();
});

test('a member who opens /team gets not-found', async ({ page }) => {
  await signIn(page, 'member');
  await page.goto('/team');
  await expect(page.getByText("This page doesn't exist")).toBeVisible();
});

test('your own row offers no actions', async ({ page }) => {
  await signIn(page, 'admin');
  await page.goto('/team');
  await expect(rowOf(page, PEOPLE.admin.email).getByText('You', { exact: true })).toBeVisible();
  await expect(
    page.getByRole('button', { name: `Actions for ${PEOPLE.admin.name}` }),
  ).toHaveCount(0);
  await expect(
    page.getByRole('button', { name: `Actions for ${PEOPLE.member.name}` }),
  ).toBeVisible();
});

test('an admin makes a member an admin and back', async ({ page }) => {
  await signIn(page, 'admin');
  await page.goto('/team');
  const row = rowOf(page, PEOPLE.member.email);
  await expect(row.getByText('Member', { exact: true })).toBeVisible();

  await openActions(page, PEOPLE.member.name);
  await page.getByRole('menuitem', { name: 'Make admin' }).click();
  await expect(row.getByText('Admin', { exact: true })).toBeVisible();

  await openActions(page, PEOPLE.member.name);
  await page.getByRole('menuitem', { name: 'Make member' }).click();
  await expect(row.getByText('Member', { exact: true })).toBeVisible();
});

test('an admin deactivates a person and reactivates them', async ({ page }) => {
  await signIn(page, 'admin');
  await page.goto('/team');
  await openActions(page, PEOPLE.member.name);
  await page.getByRole('menuitem', { name: 'Deactivate' }).click();
  await expect(
    page.getByText('They will be signed out and will not be able to sign in.'),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Deactivate' }).click();
  await expect(page.getByText('Deactivated')).toBeVisible();

  await openActions(page, PEOPLE.member.name);
  await page.getByRole('menuitem', { name: 'Reactivate' }).click();
  await expect(page.getByText('Deactivated')).toHaveCount(0);
});

test('an admin resets a password, and the person must then choose a new one', async ({
  page,
}) => {
  await signIn(page, 'admin');
  await page.goto('/team');
  await openActions(page, PEOPLE.member.name);
  await page.getByRole('menuitem', { name: 'Reset password' }).click();
  await page.getByLabel('Temporary password').fill('new-temp-4567');
  await page.getByRole('button', { name: 'Reset password' }).click();
  await expect(
    rowOf(page, PEOPLE.member.email).getByText('Has not set a password yet'),
  ).toBeVisible();

  await page.getByRole('button', { name: PEOPLE.admin.name }).click();
  await page.getByRole('menuitem', { name: 'Sign out' }).click();
  await page.getByLabel('Email').fill(PEOPLE.member.email);
  await page.getByLabel('Password').fill('new-temp-4567');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/change-password$/);
});

test('a person deactivated while signed in is refused on their next page', async ({
  browser,
  baseURL,
}) => {
  const staff = await (await browser.newContext({ baseURL })).newPage();
  await signIn(staff, 'member');
  const boss = await (await browser.newContext({ baseURL })).newPage();
  await signIn(boss, 'admin');
  await boss.goto('/team');
  await boss.getByRole('button', { name: `Actions for ${PEOPLE.member.name}` }).click();
  await boss.getByRole('menuitem', { name: 'Deactivate' }).click();
  await boss.getByRole('button', { name: 'Deactivate' }).click();
  await expect(boss.getByText('Deactivated')).toBeVisible();
  await staff.goto('/home');
  await expect(staff).toHaveURL(/\/sign-in$/);
});

test('a person deactivated while signed in cannot save from a page they still have open', async ({
  browser,
  baseURL,
}) => {
  const staff = await (await browser.newContext({ baseURL })).newPage();
  await signIn(staff, 'member');
  await staff.goto('/profile');
  await expect(staff.getByLabel('Your name')).toBeVisible();

  const boss = await (await browser.newContext({ baseURL })).newPage();
  await signIn(boss, 'admin');
  await boss.goto('/team');
  await openActions(boss, PEOPLE.member.name);
  await boss.getByRole('menuitem', { name: 'Deactivate' }).click();
  await boss.getByRole('button', { name: 'Deactivate' }).click();
  await expect(boss.getByText('Deactivated')).toBeVisible();

  await staff.getByLabel('Your name').fill('Changed After Leaving');
  await staff.getByRole('button', { name: 'Save name' }).click();
  await expect(staff).toHaveURL(/\/sign-in$/);

  await boss.reload();
  await expect(rowOf(boss, PEOPLE.member.email).getByText(PEOPLE.member.name)).toBeVisible();
  await expect(boss.getByText('Changed After Leaving')).toHaveCount(0);
});

test('an account switched off behind the app’s back is refused at once, session or not', async ({
  page,
}) => {
  await signIn(page, 'member');
  await page.goto('/profile');
  await expect(page.getByLabel('Your name')).toBeVisible();

  // The session is still in the database: only the account's own flag says no.
  await switchOffBehindTheApp(PEOPLE.member.email);

  await page.getByLabel('Your name').fill('Changed After Leaving');
  await page.getByRole('button', { name: 'Save name' }).click();
  await expect(page).toHaveURL(/\/sign-in$/);
  await page.goto('/clients');
  await expect(page).toHaveURL(/\/sign-in$/);

  await page.context().clearCookies();
  await signIn(page, 'admin');
  await page.goto('/team');
  await expect(rowOf(page, PEOPLE.member.email).getByText(PEOPLE.member.name)).toBeVisible();
  await expect(page.getByText('Changed After Leaving')).toHaveCount(0);
});

test('Team says so when the server cannot be reached, and keeps what was typed', async ({
  page,
}) => {
  await signIn(page, 'admin');
  await page.goto('/team');
  const restore = await cutOffActions(page);
  const row = rowOf(page, PEOPLE.member.email);

  await page.getByRole('button', { name: 'Add person' }).click();
  const adding = page.getByRole('dialog');
  await adding.getByLabel('Name').fill('Rafi Khan');
  await adding.getByLabel('Email').fill('rafi@rapidtech.test');
  await adding.getByLabel('Temporary password').fill('temp-pass-123');
  await adding.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(adding.getByRole('alert')).toContainText('Could not reach the server');
  await expect(adding.getByLabel('Name')).toHaveValue('Rafi Khan');

  // A reload between steps, so each message seen is that step's own.
  await page.reload();
  await openActions(page, PEOPLE.member.name);
  await page.getByRole('menuitem', { name: 'Make admin' }).click();
  await expect(row.getByRole('alert')).toContainText('Could not reach the server');

  await page.reload();
  await openActions(page, PEOPLE.member.name);
  await page.getByRole('menuitem', { name: 'Deactivate' }).click();
  await page.getByRole('button', { name: 'Deactivate' }).click();
  await expect(row.getByRole('alert')).toContainText('Could not reach the server');

  await page.reload();
  await openActions(page, PEOPLE.member.name);
  await page.getByRole('menuitem', { name: 'Reset password' }).click();
  const resetting = page.getByRole('dialog');
  await resetting.getByLabel('Temporary password').fill('temp-pass-456');
  await resetting.getByRole('button', { name: 'Reset password' }).click();
  await expect(resetting.getByRole('alert')).toContainText('Could not reach the server');

  // Back in touch: the same dialog goes through, and nothing else was changed.
  await restore();
  await resetting.getByRole('button', { name: 'Reset password' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(row.getByText('Member', { exact: true })).toBeVisible();
  await expect(row.getByText('Deactivated')).toHaveCount(0);
  await expect(page.getByText('Rafi Khan')).toHaveCount(0);
});

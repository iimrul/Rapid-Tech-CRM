import { expect, test } from '@playwright/test';
import { PEOPLE } from './fixtures';
import { openAndChoose, reseed, signIn } from './helpers';

test.beforeEach(reseed);

test('a signed-out visitor is sent to sign-in', async ({ page }) => {
  await page.goto('/home');
  await expect(page).toHaveURL(/\/sign-in$/);
});

test('a signed-out request is turned away before any app page is built', async ({ request }) => {
  for (const address of ['/home', '/clients', '/team', '/profile']) {
    const response = await request.get(address, { maxRedirects: 0 });
    expect(response.status(), address).toBe(307);
    expect(response.headers().location, address).toMatch(/\/sign-in$/);
  }
});

test('the front door sends a signed-out visitor to sign-in', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveURL(/\/sign-in$/);
  await expect(page.getByRole('heading', { name: 'Rapid Tech CRM' })).toBeVisible();
});

test('a wrong password shows one neutral message', async ({ page }) => {
  await page.goto('/sign-in');
  await page.getByLabel('Email').fill(PEOPLE.admin.email);
  await page.getByLabel('Password').fill('not-the-password');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByText('Email or password is incorrect.')).toBeVisible();
  // The email stays in the field, so only the password needs retyping.
  await expect(page.getByLabel('Email')).toHaveValue(PEOPLE.admin.email);
});

test('an unknown email gets the same message as a wrong password', async ({ page }) => {
  await page.goto('/sign-in');
  await page.getByLabel('Email').fill('nobody@rapidtech.test');
  await page.getByLabel('Password').fill(PEOPLE.admin.password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByText('Email or password is incorrect.')).toBeVisible();
});

test('an admin signs in and out', async ({ page }) => {
  await signIn(page, 'admin');
  await expect(page).toHaveURL(/\/home$/);
  // The round button with your initials carries your name and opens your menu.
  await openAndChoose(
    page.getByRole('button', { name: PEOPLE.admin.name }),
    page.getByRole('menuitem', { name: 'Sign out' }),
  );
  await expect(page).toHaveURL(/\/sign-in$/);

  // Signed out for real: the app is closed again.
  await page.goto('/home');
  await expect(page).toHaveURL(/\/sign-in$/);
});

test('the email may be typed in capitals', async ({ page }) => {
  await page.goto('/sign-in');
  await page.getByLabel('Email').fill('ADMIN@RapidTech.TEST');
  await page.getByLabel('Password').fill(PEOPLE.admin.password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/home$/);
});

test('a newcomer must set a new password before anything else', async ({ page }) => {
  await signIn(page, 'newcomer');
  await expect(page).toHaveURL(/\/change-password$/);
  await page.goto('/home');
  await expect(page).toHaveURL(/\/change-password$/);

  await page.getByLabel('Current password').fill(PEOPLE.newcomer.password);
  await page.getByLabel('New password', { exact: true }).fill('brand-new-pass-789');
  await page.getByLabel('Confirm new password').fill('brand-new-pass-78');
  await page.getByRole('button', { name: 'Save password' }).click();
  await expect(page.getByText('The two new passwords do not match.')).toBeVisible();

  await page.getByLabel('Current password').fill('not-my-password');
  await page.getByLabel('New password', { exact: true }).fill('brand-new-pass-789');
  await page.getByLabel('Confirm new password').fill('brand-new-pass-789');
  await page.getByRole('button', { name: 'Save password' }).click();
  await expect(page.getByText('Your current password is incorrect.')).toBeVisible();

  await page.getByLabel('Current password').fill(PEOPLE.newcomer.password);
  await page.getByLabel('New password', { exact: true }).fill('brand-new-pass-789');
  await page.getByLabel('Confirm new password').fill('brand-new-pass-789');
  await page.getByRole('button', { name: 'Save password' }).click();
  await expect(page).toHaveURL(/\/home$/);
  await expect(page.getByRole('button', { name: PEOPLE.newcomer.name })).toBeVisible();
});

test('a newcomer can sign out instead of choosing a password', async ({ page }) => {
  await signIn(page, 'newcomer');
  await expect(page).toHaveURL(/\/change-password$/);
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page).toHaveURL(/\/sign-in$/);
});

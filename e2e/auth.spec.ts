import { expect, test, type Page } from '@playwright/test';
import { createAccount } from '@/server/people/accounts';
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

test('the sign-in library has no web address of its own', async ({ page, request }) => {
  // Signed out, its old address is turned away like any other.
  const signedOut = await request.post('/api/auth/sign-in/email', {
    data: { email: PEOPLE.admin.email, password: PEOPLE.admin.password },
    maxRedirects: 0,
  });
  expect(signedOut.status()).toBe(307);
  expect(signedOut.headers().location).toMatch(/\/sign-in$/);
  // Signed in, the app's own "doesn't exist" page answers (an unknown address
  // shows it inside the app), never the library: no session handed out, no
  // name changed.
  await signIn(page, 'admin');
  const session = await page.request.get('/api/auth/get-session');
  expect(session.headers()['content-type']).toMatch(/^text\/html/);
  // The apostrophe arrives escaped, one way or another.
  expect(await session.text()).toMatch(/This page doesn\S{1,6}t exist/);
  const update = await page.request.post('/api/auth/update-user', { data: { name: 'Taken' } });
  expect(update.headers()['content-type'] ?? '').not.toMatch(/json/);
  await page.goto('/profile');
  await expect(page.getByRole('button', { name: PEOPLE.admin.name })).toBeVisible();
});

/** Tries to sign in and waits for the answer. */
async function trySignIn(page: Page, email: string, password: string): Promise<void> {
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await Promise.all([
    page.waitForResponse(
      (response) => response.request().method() === 'POST' && /\/sign-in$/.test(response.url()),
    ),
    page.getByRole('button', { name: 'Sign in' }).click(),
  ]);
}

test('after five wrong passwords, even the right one has to wait', async ({ page }, info) => {
  // A person and an address of this test's own, so its failures hold up no other test.
  const email = `guarded-${info.project.name}@example.test`;
  const password = 'the-right-one-123';
  await createAccount({
    name: 'Guarded',
    email,
    role: 'member',
    password,
    mustChangePassword: false,
  });
  await page.setExtraHTTPHeaders({
    'x-forwarded-for': info.project.name === 'phone' ? '203.0.113.2' : '203.0.113.1',
  });
  await page.goto('/sign-in');
  for (let attempt = 0; attempt < 5; attempt += 1) {
    await trySignIn(page, email, 'not-the-password');
    await expect(page.getByText('Email or password is incorrect.')).toBeVisible();
  }
  await trySignIn(page, email, password);
  await expect(page.getByText('Too many attempts. Try again in 15 minutes.')).toBeVisible();
  await expect(page).toHaveURL(/\/sign-in$/);
});

test('of eight wrong passwords sent in the same instant, only five are checked', async ({
  context,
}, info) => {
  // A person and an address of this test's own, as above.
  const email = `burst-${info.project.name}@example.test`;
  await createAccount({
    name: 'Burst',
    email,
    role: 'member',
    password: 'the-right-one-123',
    mustChangePassword: false,
  });
  await context.setExtraHTTPHeaders({
    'x-forwarded-for': info.project.name === 'phone' ? '203.0.113.4' : '203.0.113.3',
  });
  const pages: Page[] = [];
  for (let i = 0; i < 8; i += 1) {
    const page = await context.newPage();
    await page.goto('/sign-in');
    await page.getByLabel('Email').fill(email);
    await page.getByLabel('Password').fill('not-the-password');
    pages.push(page);
  }
  // All eight leave together, before any of them has been answered.
  await Promise.all(pages.map((page) => page.getByRole('button', { name: 'Sign in' }).click()));

  const answers = { checked: 0, waiting: 0 };
  for (const page of pages) {
    const answer = page.getByText(/Email or password is incorrect\.|Too many attempts\./);
    await expect(answer).toBeVisible();
    if ((await answer.textContent())?.startsWith('Too many attempts.')) answers.waiting += 1;
    else answers.checked += 1;
  }
  expect(answers).toEqual({ checked: 5, waiting: 3 });
});

test('an email longer than any account has is refused without being counted', async ({
  page,
}, info) => {
  await page.setExtraHTTPHeaders({
    'x-forwarded-for': info.project.name === 'phone' ? '203.0.113.6' : '203.0.113.5',
  });
  const email = `${'a'.repeat(250)}@example.test`;
  // One try more than a counted email gets: none of them has to wait. Each
  // starts from a page with no answer on it, so the answer seen is its own.
  for (let attempt = 0; attempt < 6; attempt += 1) {
    await page.goto('/sign-in');
    await trySignIn(page, email, 'not-the-password');
    await expect(page.getByText('Email or password is incorrect.')).toBeVisible();
    await expect(page.getByText(/Too many attempts\./)).toHaveCount(0);
  }
});

test('a current password is guessed no faster than a sign-in', async ({ page }, info) => {
  // A person and an address of this test's own, as above.
  const email = `changer-${info.project.name}@example.test`;
  const password = 'the-right-one-123';
  await createAccount({
    name: 'Changer',
    email,
    role: 'member',
    password,
    mustChangePassword: true,
  });
  await page.setExtraHTTPHeaders({
    'x-forwarded-for': info.project.name === 'phone' ? '203.0.113.8' : '203.0.113.7',
  });
  await page.goto('/sign-in');
  await trySignIn(page, email, password);
  await expect(page).toHaveURL(/\/change-password$/);

  const tryChange = async (current: string) => {
    await page.getByLabel('Current password').fill(current);
    await page.getByLabel('New password', { exact: true }).fill('brand-new-pass-789');
    await page.getByLabel('Confirm new password').fill('brand-new-pass-789');
    await Promise.all([
      page.waitForResponse((response) => response.request().method() === 'POST'),
      page.getByRole('button', { name: 'Save password' }).click(),
    ]);
  };
  for (let attempt = 0; attempt < 5; attempt += 1) {
    await tryChange('not-my-password');
    await expect(page.getByText('Your current password is incorrect.')).toBeVisible();
  }
  // Even the right one now waits, and the password stays as it was.
  await tryChange(password);
  await expect(page.getByText('Too many attempts. Try again in 15 minutes.')).toBeVisible();
  await expect(page).toHaveURL(/\/change-password$/);
});

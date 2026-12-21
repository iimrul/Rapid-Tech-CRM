import { expect, test } from '@playwright/test';
import { PEOPLE } from './fixtures';
import { cutOffActions, openAndChoose, openMenuIfPhone, reseed, signIn } from './helpers';

test.beforeEach(reseed);

test('an admin sees every section of the menu', async ({ page }, info) => {
  await signIn(page, 'admin');
  await openMenuIfPhone(page, info.project.name);
  for (const name of [
    'Home',
    'My Work',
    'Leads',
    'Clients',
    'Projects',
    'Tasks',
    'Invoices',
    'Team',
    'Settings',
  ]) {
    await expect(page.getByRole('link', { name, exact: true })).toBeVisible();
  }
  // Kept for comparing the shell with the design by eye.
  await page.screenshot({ path: `test-results/home-${info.project.name}.png`, fullPage: true });
});

test('the Rapid Tech logo is on the sign-in page and its mark beside the name in the app', async ({
  page,
}) => {
  await page.goto('/sign-in');
  // The white logo sits on a dark panel; with the word "CRM" it is the page's heading.
  const heading = page.getByRole('heading', { name: 'Rapid Tech CRM' });
  await expect(heading.getByRole('img', { name: 'Rapid Tech' })).toBeVisible();

  await signIn(page, 'member');
  const home = page.getByRole('link', { name: 'Rapid Tech CRM' });
  await expect(home.locator('img')).toBeVisible();
  await expect(home.locator('img')).toHaveAttribute('src', /rapid-tech-mark/);
});

test("the browser tab shows the Rapid Tech icon, not the framework's", async ({ page }) => {
  await page.goto('/sign-in');
  const icon = page.locator('head link[rel="icon"]');
  await expect(icon).toHaveCount(1);
  await expect(icon).toHaveAttribute('href', /^\/icon\.png/);

  const served = await page.request.get((await icon.getAttribute('href')) ?? '');
  expect(served.status()).toBe(200);
  expect(served.headers()['content-type']).toBe('image/png');
  // The framework's own icon is gone: its old address is now just an unknown page.
  const old = await page.request.get('/favicon.ico');
  expect(old.headers()['content-type']).not.toMatch(/^image\//);
});

test('a member sees no Team link', async ({ page }, info) => {
  await signIn(page, 'member');
  await openMenuIfPhone(page, info.project.name);
  await expect(page.getByRole('link', { name: 'Clients', exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Team', exact: true })).toHaveCount(0);
});

test('on a phone the menu is a drawer', async ({ page }, info) => {
  test.skip(info.project.name !== 'phone');
  await signIn(page, 'admin');
  await expect(page.getByRole('link', { name: 'Clients', exact: true })).toBeHidden();
  await page.getByRole('button', { name: 'Open menu' }).click();
  await page.getByRole('link', { name: 'Clients', exact: true }).click();
  await expect(page).toHaveURL(/\/clients$/);
  await expect(page.getByRole('link', { name: 'Team', exact: true })).toBeHidden();
});

test('the menu can be collapsed and stays collapsed', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop');
  await signIn(page, 'admin');
  await page.getByRole('button', { name: 'Collapse menu' }).click();
  await expect(page.getByRole('button', { name: 'Expand menu' })).toBeVisible();
  // Still reachable by name when it shows icons only.
  await expect(page.getByRole('link', { name: 'Clients', exact: true })).toBeVisible();

  await page.reload();
  await expect(page.getByRole('button', { name: 'Expand menu' })).toBeVisible();
});

test('the page you are on is marked in the menu', async ({ page }, info) => {
  await signIn(page, 'admin');
  await openMenuIfPhone(page, info.project.name);
  await expect(page.getByRole('link', { name: 'Home', exact: true })).toHaveAttribute(
    'aria-current',
    'page',
  );
  await expect(page.getByRole('link', { name: 'Clients', exact: true })).not.toHaveAttribute(
    'aria-current',
    'page',
  );
});

test('the + New menu offers a new client', async ({ page }) => {
  await signIn(page, 'member');
  await openAndChoose(
    page.getByRole('button', { name: 'New' }),
    page.getByRole('menuitem', { name: 'Client' }),
  );
  await expect(page).toHaveURL(/\/clients\/new$/);
});

test('changing your name updates the top bar', async ({ page }) => {
  await signIn(page, 'member');
  await page.goto('/profile');
  await page.getByLabel('Your name').fill('Morgan Example');
  await page.getByRole('button', { name: 'Save name' }).click();
  await expect(page.getByRole('button', { name: 'Morgan Example' })).toBeVisible();
});

test('an empty name is refused', async ({ page }) => {
  await signIn(page, 'member');
  await page.goto('/profile');
  await page.getByLabel('Your name').fill('   ');
  await page.getByRole('button', { name: 'Save name' }).click();
  await expect(page.getByText('Enter your name.')).toBeVisible();
  await expect(page.getByRole('button', { name: PEOPLE.member.name })).toBeVisible();
});

test('the password can be changed from Profile', async ({ page }) => {
  await signIn(page, 'member');
  await page.goto('/profile');
  await page.getByLabel('Current password').fill(PEOPLE.member.password);
  await page.getByLabel('New password', { exact: true }).fill('a-fresh-pass-2468');
  await page.getByLabel('Confirm new password').fill('a-fresh-pass-2468');
  await page.getByRole('button', { name: 'Save password' }).click();
  await expect(page.getByText('Password changed.')).toBeVisible();
  await expect(page).toHaveURL(/\/profile$/);
});

test('an unknown address shows not-found inside the shell', async ({ page }) => {
  await signIn(page, 'member');
  await page.goto('/nowhere');
  await expect(page.getByText("This page doesn't exist")).toBeVisible();
  await expect(page.getByText('Rapid Tech CRM')).toBeVisible();
});

test('an unknown address tells a signed-out visitor nothing', async ({ page }) => {
  await page.goto('/nowhere');
  await expect(page).toHaveURL(/\/sign-in$/);
});

test('when something breaks, a plain page says so and offers to try again', async ({ page }) => {
  await signIn(page, 'member');
  await page.goto('/profile');
  const restore = await cutOffActions(page);
  await page.getByLabel('Your name').fill('Mo M.');
  await page.getByRole('button', { name: 'Save name' }).click();
  await expect(page.getByRole('heading', { name: 'Something went wrong' })).toBeVisible();

  await restore();
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByLabel('Your name')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Something went wrong' })).toHaveCount(0);
});

test('Profile has no morning email switch while email is not set up', async ({ page }) => {
  await signIn(page, 'member');
  await page.goto('/profile');
  await expect(page.getByRole('heading', { name: 'Password' })).toBeVisible();
  await expect(page.getByRole('switch', { name: 'Morning email' })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Morning email' })).toHaveCount(0);
});

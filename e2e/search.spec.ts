import { expect, test, type Page } from '@playwright/test';
import { reseed, seedClient, seedLead, seedProject, seedTask, shown, signIn } from './helpers';

test.beforeEach(reseed);

const seedAll = async () => {
  const acme = await seedClient('Acme Trading');
  const project = await seedProject({ name: 'Acme website', clientId: acme });
  await seedTask({ title: 'Call Acme about hosting', projectId: project });
  return { acme, project };
};

const group = (page: Page, name: string) => page.getByRole('region', { name, exact: true });
const searchBox = (page: Page) =>
  shown(page.getByRole('searchbox', { name: 'Search everything' }));

test('search from the top bar finds each kind and opens a result', async ({ page }, info) => {
  await seedAll();
  await signIn(page, 'member');
  if (info.project.name === 'phone') {
    await page.getByRole('link', { name: 'Search', exact: true }).click();
    await expect(page).toHaveURL(/\/search$/);
  }
  const search = searchBox(page);
  await search.fill('acme');
  await search.press('Enter');
  await expect(page).toHaveURL(/\/search\?q=acme$/);
  await expect(group(page, 'Clients').getByRole('link', { name: /Acme Trading/ })).toBeVisible();
  await expect(
    group(page, 'Tasks').getByRole('link', { name: /Call Acme about hosting/ }),
  ).toBeVisible();
  await expect(group(page, 'Contacts')).toHaveCount(0);
  // The box still says what was searched for.
  await expect(searchBox(page)).toHaveValue('acme');
  // Kept for comparing the page with the design by eye.
  await page.screenshot({ path: `test-results/search-${info.project.name}.png`, fullPage: true });

  await group(page, 'Projects').getByRole('link', { name: /Acme website/ }).click();
  await expect(page.getByRole('heading', { name: 'Acme website' })).toBeVisible();
});

test('search finds a lead and opens it', async ({ page }) => {
  await seedClient('Sara Interiors');
  const lead = await seedLead({
    contactName: 'Sara Khan',
    company: 'Bright Bakery',
    stage: 'contacted',
  });
  await signIn(page, 'member');
  await page.goto('/search?q=sara');
  // Leads come first: they are the newest names in the business.
  await expect(page.getByRole('region')).toHaveText([/^Leads/, /^Clients/]);
  const hit = group(page, 'Leads').getByRole('link', { name: /Bright Bakery/ });
  await expect(hit).toContainText('Contacted · Sara Khan');
  await hit.click();
  await expect(page).toHaveURL(new RegExp(`/leads/${lead}$`));
  await expect(page.getByRole('heading', { name: 'Bright Bakery' })).toBeVisible();
});

test('a contact found by name leads to its client', async ({ page }) => {
  const acme = await seedClient('Acme Trading', { contactName: 'Nadia Islam' });
  await signIn(page, 'member');
  await page.goto('/search?q=nadia');
  const hit = group(page, 'Contacts').getByRole('link', { name: /Nadia Islam/ });
  await expect(hit).toContainText('Acme Trading');
  await hit.click();
  await expect(page).toHaveURL(new RegExp(`/clients/${acme}$`));
});

test('searching for what does not exist says so, and an empty search explains itself', async ({
  page,
}) => {
  await seedAll();
  await signIn(page, 'member');
  await page.goto('/search?q=zebra');
  await expect(page.getByText('Nothing found for “zebra”.')).toBeVisible();
  await page.goto('/search');
  await expect(
    page.getByText('Type a name or a title to find leads, clients, contacts, projects and tasks.'),
  ).toBeVisible();
  await page.goto('/search?q=%25');
  await expect(page.getByText('Nothing found for “%”.')).toBeVisible();
});

test('more than eight of a kind shows the first eight and says so', async ({ page }) => {
  for (let n = 1; n <= 9; n += 1) await seedClient(`Zed Works ${n}`);
  await signIn(page, 'member');
  await page.goto('/search?q=zed');
  const clients = group(page, 'Clients');
  await expect(clients.getByRole('link', { name: /Zed Works/ })).toHaveCount(8);
  await expect(clients.getByText('Showing the first 8.')).toBeVisible();
});

test('one search box is on screen at any width', async ({ page }) => {
  await signIn(page, 'member');
  await page.goto('/search');
  await expect(searchBox(page)).toHaveCount(1);
});

test('on a phone the app name stays on one line beside the search button', async ({
  page,
}, info) => {
  test.skip(info.project.name !== 'phone', 'Only a phone is narrow enough to crowd the top bar.');
  await signIn(page, 'member');
  await expect(page.getByRole('link', { name: 'Search', exact: true })).toBeVisible();
  const name = await page.getByRole('link', { name: 'Rapid Tech CRM', exact: true }).boundingBox();
  // One line is about 32 px tall with its padding; a second line doubles it.
  expect(name?.height).toBeLessThan(40);
  // And nothing in the bar is pushed past the edge of the screen.
  const width = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(width).toBeLessThanOrEqual(page.viewportSize()?.width ?? 0);
});

test('search needs a sign-in', async ({ page }) => {
  await page.goto('/search?q=acme');
  await expect(page).toHaveURL(/\/sign-in$/);
});

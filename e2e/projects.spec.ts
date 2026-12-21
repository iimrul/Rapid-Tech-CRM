import { expect, test, type Page } from '@playwright/test';
import { PEOPLE } from './fixtures';
import {
  cutOffActions,
  NOT_REACHED,
  openAndChoose,
  reseed,
  seedClient,
  seedProject,
  shown,
  signIn,
  tab,
  viewerOf,
} from './helpers';

test.beforeEach(reseed);

const PROJECT_ADDRESS = /\/projects\/[0-9a-f-]{36}$/;
const BUDGET = '8,642,097.53';

const stage = (page: Page, name: string) =>
  page.getByRole('list', { name: 'Stage' }).getByRole('button', { name, exact: true });
const facts = (page: Page) => page.getByRole('group', { name: 'Project facts' });
const box = (page: Page, name: string) => page.getByRole('textbox', { name, exact: true });
const pick = (page: Page, name: string) => page.getByRole('combobox', { name, exact: true });
const save = (page: Page) => page.getByRole('button', { name: 'Save', exact: true });

const fillNew = async (
  page: Page,
  name: string,
  client = 'Acme Trading',
  kind = 'Websites & software',
) => {
  await page.goto('/projects/new');
  await box(page, 'Name').fill(name);
  await pick(page, 'Client').selectOption({ label: client });
  await pick(page, 'Kind of work').selectOption({ label: kind });
};

const newProject = async (page: Page, name: string, client?: string, kind?: string) => {
  await fillNew(page, name, client, kind);
  await page.getByRole('button', { name: 'Create project' }).click();
  // The first project page of a run is also built by the dev server here.
  await expect(page).toHaveURL(PROJECT_ADDRESS, { timeout: 60_000 });
};

test('create a project and walk it through its stages', async ({ page }, info) => {
  await seedClient('Acme Trading');
  await signIn(page, 'member');
  await newProject(page, 'Website redesign');
  await expect(page.getByRole('heading', { name: 'Website redesign' })).toBeVisible();
  await expect(stage(page, 'Planning')).toHaveAttribute('aria-current', 'step');

  await stage(page, 'Development').click();
  await expect(stage(page, 'Development')).toHaveAttribute('aria-current', 'step');
  await expect(facts(page).getByText('Active', { exact: true })).toBeVisible();
  // Kept for comparing the page with the design by eye.
  await page.screenshot({ path: `test-results/project-${info.project.name}.png`, fullPage: true });

  await stage(page, 'Launched').click();
  await expect(facts(page).getByText('Completed', { exact: true })).toBeVisible();
  await page.reload();
  await expect(stage(page, 'Launched')).toHaveAttribute('aria-current', 'step');

  await tab(page, 'Activity').click();
  const timeline = page.getByRole('list', { name: 'Activity' });
  await expect(
    timeline.getByText('moved Website redesign from Development to Launched'),
  ).toBeVisible();
  await expect(
    timeline.getByText('moved Website redesign from Planning to Development'),
  ).toBeVisible();
  await expect(timeline.getByText('created project Website redesign')).toBeVisible();
});

test('the new-project form offers only active clients and suggests you as owner', async ({
  page,
}) => {
  await seedClient('Acme Trading');
  await seedClient('Dormant Co', { status: 'inactive' });
  await signIn(page, 'member');
  await page.goto('/projects/new');
  await expect(pick(page, 'Client').locator('option')).toHaveText([
    'Choose a client…',
    'Acme Trading',
  ]);
  await expect(pick(page, 'Owner').locator('option:checked')).toHaveText(PEOPLE.member.name);
  await expect(pick(page, 'Kind of work').locator('option')).toHaveText([
    'Choose the kind of work…',
    'Websites & software',
    'Marketing & design',
    'IT services & support',
  ]);
});

test('a client chosen in the address is chosen in the form', async ({ page }) => {
  await seedClient('Acme Trading');
  const beta = await seedClient('Beta Labs');
  const dormant = await seedClient('Dormant Co', { status: 'inactive' });
  await signIn(page, 'member');
  await page.goto(`/projects/new?client=${beta}`);
  await expect(pick(page, 'Client').locator('option:checked')).toHaveText('Beta Labs');
  // An inactive client cannot get a project, so it is not chosen in advance either.
  await page.goto(`/projects/new?client=${dormant}`);
  await expect(pick(page, 'Client').locator('option:checked')).toHaveText('Choose a client…');
});

test('the form says what to fix and keeps what was typed', async ({ page }) => {
  await seedClient('Acme Trading');
  await signIn(page, 'member');
  await fillNew(page, 'Website redesign');
  await shown(page.getByLabel('Start date')).fill('2026-12-10');
  await shown(page.getByLabel('Due date')).fill('2026-12-09');
  await page.getByRole('button', { name: 'Create project' }).click();
  await expect(page.getByText('The due date cannot be before the start date.')).toBeVisible();
  await expect(box(page, 'Name')).toHaveValue('Website redesign');
  await expect(page).toHaveURL(/\/projects\/new$/);
});

test('a double click creates one project', async ({ page }) => {
  await seedClient('Acme Trading');
  await signIn(page, 'member');
  await fillNew(page, 'Solo project');
  await page.getByRole('button', { name: 'Create project' }).dblclick();
  await expect(page).toHaveURL(PROJECT_ADDRESS);
  await page.goto('/projects');
  await expect(page.getByRole('link', { name: /Solo project/ })).toHaveCount(1);
});

test('after a project is created, the new-project form is empty and works again', async ({
  page,
}) => {
  await seedClient('Acme Trading');
  await signIn(page, 'member');
  await newProject(page, 'Website redesign');
  // Without leaving the app: the form page from a moment ago is still held.
  await page.getByRole('button', { name: 'New', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Project' }).click();
  await expect(page).toHaveURL(/\/projects\/new$/);
  await expect(box(page, 'Name')).toHaveValue('');
  await expect(pick(page, 'Client').locator('option:checked')).toHaveText('Choose a client…');
  await box(page, 'Name').fill('Second project');
  await pick(page, 'Client').selectOption({ label: 'Acme Trading' });
  await pick(page, 'Kind of work').selectOption({ label: 'Marketing & design' });
  await page.getByRole('button', { name: 'Create project' }).click();
  await expect(page.getByRole('heading', { name: 'Second project' })).toBeVisible();
  await expect(stage(page, 'Brief')).toHaveAttribute('aria-current', 'step');
});

test('what you typed but have not saved survives a stage click and a look at another tab', async ({
  page,
}) => {
  await seedClient('Acme Trading');
  await signIn(page, 'member');
  await newProject(page, 'Website redesign');
  await shown(page.getByLabel('Description')).fill('Half typed brief');
  // The stage click gives the page fresh data.
  await stage(page, 'Design').click();
  await expect(stage(page, 'Design')).toHaveAttribute('aria-current', 'step');
  await expect(shown(page.getByLabel('Description'))).toHaveValue('Half typed brief');

  await tab(page, 'Activity').click();
  await expect(page.getByRole('list', { name: 'Activity' })).toBeVisible();
  await expect(save(page)).toHaveCount(0);
  await tab(page, 'Summary').click();
  await expect(shown(page.getByLabel('Description'))).toHaveValue('Half typed brief');
  await save(page).click();
  await expect(page.getByText('Saved.')).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('Description')).toHaveValue('Half typed brief');
  await expect(stage(page, 'Design')).toHaveAttribute('aria-current', 'step');
});

test('edit the details; changing the kind of work starts again at the first stage', async ({
  page,
}) => {
  await seedClient('Acme Trading');
  await signIn(page, 'member');
  await newProject(page, 'Website redesign');
  await stage(page, 'Design').click();
  await expect(stage(page, 'Design')).toHaveAttribute('aria-current', 'step');

  await pick(page, 'Kind of work').selectOption({ label: 'IT services & support' });
  await shown(page.getByLabel('Due date')).fill('2027-03-31');
  await save(page).click();
  await expect(page.getByText('Saved.')).toBeVisible();
  await expect(stage(page, 'Requested')).toHaveAttribute('aria-current', 'step');
  await expect(facts(page).getByText('31 Mar 2027')).toBeVisible();
  await expect(facts(page).getByText('IT services & support')).toBeVisible();
});

test('put on hold, resume and cancel', async ({ page }) => {
  await seedProject({ name: 'Website redesign', clientId: await seedClient('Acme Trading') });
  await signIn(page, 'member');
  await page.goto('/projects');
  await page.getByRole('link', { name: /Website redesign/ }).click();
  const status = async (item: string, shows: string) => {
    await page.getByRole('button', { name: 'Status' }).click();
    await page.getByRole('menuitem', { name: item }).click();
    await expect(facts(page).getByText(shows, { exact: true })).toBeVisible();
  };

  await status('Put on hold', 'On hold');
  await page.goto('/projects');
  await expect(page.getByRole('link', { name: /Website redesign/ })).toHaveCount(0);
  await page
    .getByRole('navigation', { name: 'Show projects' })
    .getByRole('link', { name: 'On hold' })
    .click();
  await page.getByRole('link', { name: /Website redesign/ }).click();
  await status('Resume', 'Active');
  await status('Cancel project', 'Cancelled');
});

test('the list filters by kind of work, client, owner and search', async ({ page }, info) => {
  test.skip(
    info.project.name === 'phone',
    'the list has the screen to itself on a phone; one size is enough here',
  );
  const acme = await seedClient('Acme Trading');
  const beta = await seedClient('Beta Labs');
  const ada = await viewerOf('admin');
  await seedProject({ name: 'Acme website', clientId: acme, ownerId: ada.id });
  await seedProject({ name: 'Beta campaign', clientId: beta, serviceType: 'marketing_design' });
  await signIn(page, 'member');
  await page.goto('/projects');
  const cards = (name: RegExp) => page.getByRole('link', { name });

  await pick(page, 'Filter by kind of work').selectOption({ label: 'Marketing & design' });
  await expect(page).toHaveURL(/type=marketing_design/);
  await expect(cards(/Beta campaign/)).toBeVisible();
  await expect(cards(/Acme website/)).toHaveCount(0);
  await pick(page, 'Filter by kind of work').selectOption({ label: 'All kinds of work' });

  await pick(page, 'Filter by client').selectOption({ label: 'Acme Trading' });
  await expect(cards(/Acme website/)).toBeVisible();
  await expect(cards(/Beta campaign/)).toHaveCount(0);
  await pick(page, 'Filter by client').selectOption({ label: 'All clients' });

  await pick(page, 'Filter by owner').selectOption({ label: PEOPLE.admin.name });
  await expect(cards(/Acme website/)).toBeVisible();
  await expect(cards(/Beta campaign/)).toHaveCount(0);
  await pick(page, 'Filter by owner').selectOption({ label: 'Anyone' });
  await expect(cards(/Beta campaign/)).toBeVisible();

  await page.getByRole('searchbox', { name: 'Search projects' }).fill('beta');
  await page.keyboard.press('Enter');
  await expect(cards(/Beta campaign/)).toBeVisible();
  await expect(cards(/Acme website/)).toHaveCount(0);

  // Opening a project keeps the filter.
  await cards(/Beta campaign/).click();
  await expect(page).toHaveURL(/\/projects\/[0-9a-f-]{36}\?q=beta$/);
  await page.getByRole('searchbox', { name: 'Search projects' }).fill('nothing by this name');
  await page.keyboard.press('Enter');
  await expect(shown(page.getByText('No projects match.'))).toBeVisible();
});

test('a project past its due date is marked Overdue in the list', async ({ page }) => {
  const acme = await seedClient('Acme Trading');
  await seedProject({ name: 'Late site', clientId: acme, dueDate: '2020-01-31' });
  await seedProject({ name: 'Future site', clientId: acme, dueDate: '2999-01-31' });
  await signIn(page, 'member');
  await page.goto('/projects');
  await expect(page.getByRole('link', { name: /Late site/ })).toContainText('Overdue');
  await expect(page.getByRole('link', { name: /Late site/ })).toContainText('31 Jan 2020');
  await expect(page.getByRole('link', { name: /Future site/ })).not.toContainText('Overdue');
});

test('a member has no Delete; an admin deletes after confirming', async ({ page }) => {
  const id = await seedProject({
    name: 'Short lived',
    clientId: await seedClient('Acme Trading'),
  });
  await signIn(page, 'member');
  await page.goto(`/projects/${id}`);
  await expect(page.getByRole('heading', { name: 'Short lived' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Delete', exact: true })).toHaveCount(0);

  await page.context().clearCookies();
  await signIn(page, 'admin');
  await page.goto('/projects');
  await page.getByRole('link', { name: /Short lived/ }).click();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(
    page.getByText('The project, its tasks, and their comments and files will be removed. This cannot be undone.'),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Delete project' }).click();
  await expect(page).toHaveURL(/\/projects$/);
  await expect(page.getByRole('link', { name: /Short lived/ })).toHaveCount(0);
  await page.goto(`/projects/${id}`);
  await expect(page.getByText("This page doesn't exist")).toBeVisible();
});

test('a Delete confirmation left open is closed when you come back', async ({ page }) => {
  await seedProject({ name: 'Website redesign', clientId: await seedClient('Acme Trading') });
  await signIn(page, 'admin');
  await page.goto('/projects');
  await page.getByRole('link', { name: /Website redesign/ }).click();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(page.getByRole('alertdialog')).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/\/projects$/);
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
  await page.goForward();
  await expect(page.getByRole('heading', { name: 'Website redesign' })).toBeVisible();
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
});

test('the Status menu left open is closed when you come back', async ({ page }) => {
  await seedProject({ name: 'Website redesign', clientId: await seedClient('Acme Trading') });
  await signIn(page, 'member');
  await page.goto('/projects');
  await page.getByRole('link', { name: /Website redesign/ }).click();
  await expect(page).toHaveURL(PROJECT_ADDRESS);
  await page.getByRole('button', { name: 'Status' }).click();
  await expect(page.getByRole('menu')).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/\/projects$/);
  await expect(page.getByRole('menu')).toHaveCount(0);
  await page.goForward();
  await expect(page.getByRole('heading', { name: 'Website redesign' })).toBeVisible();
  await expect(page.getByRole('menu')).toHaveCount(0);
});

test('an admin sets a budget; a member has no budget field anywhere', async ({ page }) => {
  await seedClient('Acme Trading');
  await signIn(page, 'admin');
  await fillNew(page, 'Website redesign');
  await box(page, 'Budget').fill('8642097.53');
  await page.getByRole('button', { name: 'Create project' }).click();
  await expect(page).toHaveURL(PROJECT_ADDRESS);
  await expect(box(page, 'Budget')).toHaveValue(BUDGET);
  await box(page, 'Budget').fill('twelve');
  await save(page).click();
  await expect(page.getByText('Enter an amount, like 1500 or 1,500.50.')).toBeVisible();

  const url = page.url();
  await page.context().clearCookies();
  await signIn(page, 'member');
  await page.goto(url);
  await expect(page.getByRole('heading', { name: 'Website redesign' })).toBeVisible();
  await expect(page.getByLabel('Budget')).toHaveCount(0);
  await expect(page.getByText(/Budget|8,642,097/)).toHaveCount(0);
  await page.goto('/projects/new');
  await expect(box(page, 'Name')).toBeVisible();
  await expect(page.getByLabel('Budget')).toHaveCount(0);
});

test('a malformed or unknown project address shows not-found inside the app', async ({
  page,
}) => {
  await signIn(page, 'member');
  for (const address of [
    '/projects/not-a-uuid',
    '/projects/00000000-0000-4000-8000-000000000000',
    '/projects?client=not-a-uuid',
  ]) {
    await page.goto(address);
    await expect(page.getByText("This page doesn't exist")).toBeVisible();
    await expect(page.getByRole('link', { name: 'Rapid Tech CRM' })).toBeVisible();
  }
});

test('a save or a stage click that cannot reach the server says so and loses nothing', async ({
  page,
}) => {
  await seedClient('Acme Trading');
  await signIn(page, 'member');
  await newProject(page, 'Website redesign');
  await shown(page.getByLabel('Description')).fill('Half typed brief');
  const restore = await cutOffActions(page);
  await save(page).click();
  await expect(shown(page.getByText(NOT_REACHED))).toBeVisible();
  await expect(shown(page.getByLabel('Description'))).toHaveValue('Half typed brief');
  await restore();
  await save(page).click();
  await expect(page.getByText('Saved.')).toBeVisible();
  await expect(shown(page.getByText(NOT_REACHED))).toHaveCount(0);

  const restoreAgain = await cutOffActions(page);
  await stage(page, 'Design').click();
  await expect(shown(page.getByText(NOT_REACHED))).toBeVisible();
  await expect(stage(page, 'Planning')).toHaveAttribute('aria-current', 'step');
  await restoreAgain();
  await stage(page, 'Design').click();
  await expect(stage(page, 'Design')).toHaveAttribute('aria-current', 'step');
  await page.reload();
  await expect(page.getByLabel('Description')).toHaveValue('Half typed brief');
});

test('saving one field does not undo a colleague’s change to another', async ({
  browser,
  baseURL,
}) => {
  const id = await seedProject({
    name: 'Website redesign',
    clientId: await seedClient('Acme Trading'),
  });
  const mo = await (await browser.newContext({ baseURL })).newPage();
  await signIn(mo, 'member');
  await mo.goto(`/projects/${id}`);
  const ada = await (await browser.newContext({ baseURL })).newPage();
  await signIn(ada, 'admin');
  await ada.goto(`/projects/${id}`);

  await ada.getByLabel('Description').fill('Ada wrote the brief.');
  await save(ada).click();
  await expect(ada.getByText('Saved.')).toBeVisible();
  // Mo's page is older than Ada's save.
  await mo.getByLabel('Due date').fill('2027-02-28');
  await save(mo).click();
  await expect(mo.getByText('Saved.')).toBeVisible();

  await ada.reload();
  await expect(ada.getByLabel('Description')).toHaveValue('Ada wrote the brief.');
  await expect(ada.getByLabel('Due date')).toHaveValue('2027-02-28');
});

test('on a phone the list and the project are separate screens', async ({ page }, info) => {
  test.skip(info.project.name !== 'phone');
  const id = await seedProject({
    name: 'Website redesign',
    clientId: await seedClient('Acme Trading'),
  });
  await signIn(page, 'member');
  await page.goto(`/projects/${id}`);
  await expect(page.getByRole('searchbox', { name: 'Search projects' })).toBeHidden();
  // The last stage is reachable by scrolling the bar.
  await stage(page, 'Launched').click();
  await expect(stage(page, 'Launched')).toHaveAttribute('aria-current', 'step');
  await page.getByRole('link', { name: 'Projects', exact: true }).click();
  await expect(page.getByRole('searchbox', { name: 'Search projects' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Website redesign' })).toBeHidden();
});

test('+ New offers a project', async ({ page }) => {
  await signIn(page, 'member');
  await openAndChoose(
    page.getByRole('button', { name: 'New', exact: true }),
    page.getByRole('menuitem', { name: 'Project' }),
  );
  await expect(page).toHaveURL(/\/projects\/new$/);
});

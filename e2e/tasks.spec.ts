import { expect, test, type Page } from '@playwright/test';
import { addDays } from '@/lib/dates';
import { deactivatePerson } from '@/server/people/service';
import { getTask } from '@/server/tasks/service';
import { PEOPLE } from './fixtures';
import {
  cutOffActions,
  e2eToday,
  NOT_REACHED,
  reseed,
  seedClient,
  seedLead,
  seedProject,
  seedTask,
  shown,
  signIn,
  tab,
  viewerOf,
} from './helpers';

test.beforeEach(reseed);

const TASK_ADDRESS = /\/tasks\/[0-9a-f-]{36}$/;

const facts = (page: Page) => page.getByRole('group', { name: 'Task facts' });
const box = (page: Page, name: string) => page.getByRole('textbox', { name, exact: true });
const pick = (page: Page, name: string) => page.getByRole('combobox', { name, exact: true });
const save = (page: Page) => page.getByRole('button', { name: 'Save', exact: true });
const row = (page: Page, title: string) => page.getByRole('link', { name: new RegExp(title) });
const group = (page: Page, name: string) => page.getByRole('region', { name, exact: true });

test('create a task for a project, see it there, and finish it there', async ({ page }) => {
  const project = await seedProject({
    name: 'Website redesign',
    clientId: await seedClient('Acme Trading'),
  });
  await signIn(page, 'member');
  await page.goto(`/projects/${project}`);
  await page.getByRole('link', { name: 'New task' }).click();
  await expect(page).toHaveURL(new RegExp(`/tasks/new\\?project=${project}$`));
  await expect(pick(page, 'Linked to').locator('option:checked')).toHaveText(
    'Project · Website redesign (Acme Trading)',
  );
  await expect(pick(page, 'Assigned to').locator('option:checked')).toHaveText(
    PEOPLE.member.name,
  );
  await box(page, 'Title').fill('Draft the sitemap');
  await page.getByRole('button', { name: 'Create task' }).click();
  await expect(page).toHaveURL(TASK_ADDRESS);
  await expect(page.getByRole('heading', { name: 'Draft the sitemap' })).toBeVisible();

  await facts(page).getByRole('link', { name: 'Website redesign' }).click();
  await tab(page, 'Tasks').click();
  await page.getByRole('button', { name: 'Mark done: Draft the sitemap' }).click();
  await expect(page.getByRole('button', { name: 'Reopen: Draft the sitemap' })).toBeVisible();
  await tab(page, 'Summary').click();
  await expect(page.getByText('1 of 1 tasks done')).toBeVisible();
  await tab(page, 'Activity').click();
  await expect(
    page.getByRole('list', { name: 'Activity' }).getByText('completed task Draft the sitemap'),
  ).toBeVisible();
});

test('New task from a finished project is linked to that project', async ({ page }) => {
  const project = await seedProject({
    name: 'Website redesign',
    clientId: await seedClient('Acme Trading'),
    status: 'completed',
  });
  await signIn(page, 'member');
  await page.goto(`/projects/${project}`);
  await page.getByRole('link', { name: 'New task' }).click();
  await expect(page).toHaveURL(new RegExp(`/tasks/new\\?project=${project}$`));
  // Finished projects are not offered for new tasks in general, but the one
  // the task was started from is: marked, and chosen.
  await expect(pick(page, 'Linked to').locator('option:checked')).toHaveText(
    'Project · Website redesign (Acme Trading) · completed',
  );
  await box(page, 'Title').fill('Send the launch report');
  await page.getByRole('button', { name: 'Create task' }).click();
  await expect(page).toHaveURL(TASK_ADDRESS);

  await facts(page).getByRole('link', { name: 'Website redesign' }).click();
  await tab(page, 'Tasks').click();
  await expect(page.getByRole('link', { name: /Send the launch report/ })).toBeVisible();
});

test('New task from an inactive client is linked to that client', async ({ page }) => {
  const dormant = await seedClient('Dormant Co', { status: 'inactive' });
  await signIn(page, 'member');
  await page.goto(`/clients/${dormant}?tab=tasks`);
  await page.getByRole('link', { name: 'New task' }).click();
  await expect(page).toHaveURL(new RegExp(`/tasks/new\\?client=${dormant}$`));
  await expect(pick(page, 'Linked to').locator('option:checked')).toHaveText(
    'Client · Dormant Co · inactive',
  );
  await box(page, 'Title').fill('Ask about renewing');
  await page.getByRole('button', { name: 'Create task' }).click();
  await expect(page).toHaveURL(TASK_ADDRESS);

  await facts(page).getByRole('link', { name: 'Dormant Co' }).click();
  await tab(page, 'Tasks').click();
  await expect(page.getByRole('link', { name: /Ask about renewing/ })).toBeVisible();
});

test('a task linked to a lead names the lead and leads to it', async ({ page }) => {
  const lead = await seedLead({ contactName: 'Sara Khan', company: 'Bright Bakery' });
  await seedTask({ title: 'Send the proposal', leadId: lead });
  await signIn(page, 'member');
  await page.goto('/tasks');
  await expect(row(page, 'Send the proposal')).toContainText('Bright Bakery');
  await row(page, 'Send the proposal').click();
  await expect(page).toHaveURL(TASK_ADDRESS);
  await facts(page).getByRole('link', { name: 'Bright Bakery' }).click();
  await expect(page).toHaveURL(new RegExp(`/leads/${lead}$`));
});

test('one click marks a task done and one reopens it', async ({ page }, info) => {
  const id = await seedTask({ title: 'Call the client back' });
  await signIn(page, 'member');
  await page.goto(`/tasks/${id}`);
  await page.getByRole('button', { name: 'Mark done', exact: true }).click();
  await expect(facts(page).getByText('Done', { exact: true })).toBeVisible();
  // Kept for comparing the page with the design by eye.
  await page.screenshot({ path: `test-results/task-${info.project.name}.png`, fullPage: true });
  await page.getByRole('button', { name: 'Reopen', exact: true }).click();
  await expect(facts(page).getByText('To do', { exact: true })).toBeVisible();

  await page.goto('/tasks');
  await page.getByRole('button', { name: 'Mark done: Call the client back' }).click();
  // The default list shows open tasks.
  await expect(row(page, 'Call the client back')).toHaveCount(0);
  await page
    .getByRole('navigation', { name: 'Show tasks' })
    .getByRole('link', { name: 'Done' })
    .click();
  await expect(
    group(page, 'Completed').getByRole('button', { name: 'Reopen: Call the client back' }),
  ).toBeVisible();
});

test('a double click on Done finishes the task once', async ({ page }) => {
  const id = await seedTask({ title: 'Call the client back' });
  await signIn(page, 'member');
  await page.goto('/tasks');
  await page.getByRole('button', { name: 'Mark done: Call the client back' }).dblclick();
  await expect(row(page, 'Call the client back')).toHaveCount(0);
  expect((await getTask(await viewerOf('member'), id)).status).toBe('done');
  await page.goto(`/tasks/${id}`);
  await expect(facts(page).getByText('Done', { exact: true })).toBeVisible();
});

test('edit a task; choosing Done in the form completes it', async ({ page }) => {
  const id = await seedTask({ title: 'Call the client back' });
  await signIn(page, 'member');
  await page.goto(`/tasks/${id}`);
  await box(page, 'Title').fill('Call the client back about the invoice');
  await pick(page, 'Priority').selectOption({ label: 'High' });
  await pick(page, 'Status').selectOption({ label: 'Done' });
  await save(page).click();
  await expect(page.getByText('Saved.')).toBeVisible();
  await expect(facts(page).getByText('Done', { exact: true })).toBeVisible();
  await expect(facts(page).getByText('High priority')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Reopen', exact: true })).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole('heading', { name: 'Call the client back about the invoice' }),
  ).toBeVisible();
});

test('a task can be moved from a project to a client and to nothing', async ({ page }) => {
  const acme = await seedClient('Acme Trading');
  const project = await seedProject({ name: 'Website redesign', clientId: acme });
  const id = await seedTask({ title: 'Draft the sitemap', projectId: project });
  await signIn(page, 'member');
  await page.goto(`/tasks/${id}`);
  await expect(facts(page).getByRole('link', { name: 'Website redesign' })).toBeVisible();

  await pick(page, 'Linked to').selectOption({ label: 'Client · Acme Trading' });
  await save(page).click();
  await expect(page.getByText('Saved.')).toBeVisible();
  await expect(facts(page).getByRole('link', { name: 'Acme Trading' })).toBeVisible();

  await pick(page, 'Linked to').selectOption({ label: 'Nothing (a general task)' });
  await save(page).click();
  await expect(facts(page).getByText('General task')).toBeVisible();
  await page.reload();
  await expect(pick(page, 'Linked to').locator('option:checked')).toHaveText(
    'Nothing (a general task)',
  );
});

test('the new-task form says what to fix and keeps what was typed', async ({ page }) => {
  await signIn(page, 'member');
  await page.goto('/tasks/new');
  await box(page, 'Title').fill('   ');
  await box(page, 'Description').fill('Half a thought');
  await shown(page.getByLabel('Due date')).fill('2026-12-31');
  await page.getByRole('button', { name: 'Create task' }).click();
  await expect(page.getByText('Enter what needs doing.')).toBeVisible();
  await expect(box(page, 'Description')).toHaveValue('Half a thought');
  await expect(shown(page.getByLabel('Due date'))).toHaveValue('2026-12-31');
  await expect(page).toHaveURL(/\/tasks\/new$/);
});

test('a double click creates one task', async ({ page }) => {
  await signIn(page, 'member');
  await page.goto('/tasks/new');
  await box(page, 'Title').fill('Only once');
  await page.getByRole('button', { name: 'Create task' }).dblclick();
  await expect(page).toHaveURL(TASK_ADDRESS);
  await page.goto('/tasks');
  await expect(row(page, 'Only once')).toHaveCount(1);
});

test('a client chosen in the address is chosen in the new-task form', async ({ page }) => {
  const acme = await seedClient('Acme Trading');
  await signIn(page, 'member');
  await page.goto(`/tasks/new?client=${acme}`);
  await expect(pick(page, 'Linked to').locator('option:checked')).toHaveText(
    'Client · Acme Trading',
  );
  await expect(pick(page, 'Priority').locator('option:checked')).toHaveText('Medium');
});

test('tasks are grouped by when they are due', async ({ page }) => {
  const today = e2eToday();
  await seedTask({ title: 'Was due yesterday', dueDate: addDays(today, -1) });
  await seedTask({ title: 'Due today', dueDate: today });
  await seedTask({ title: 'Due this week', dueDate: addDays(today, 7) });
  await seedTask({ title: 'Due next month', dueDate: addDays(today, 30) });
  await seedTask({ title: 'Whenever' });
  await signIn(page, 'member');
  await page.goto('/tasks');
  for (const [name, title] of [
    ['Overdue', 'Was due yesterday'],
    ['Today', 'Due today'],
    ['Next 7 days', 'Due this week'],
    ['Later', 'Due next month'],
    ['No date', 'Whenever'],
  ] as const) {
    await expect(group(page, name).getByRole('link')).toHaveCount(1);
    await expect(group(page, name).getByRole('link', { name: new RegExp(title) })).toBeVisible();
  }
  await expect(group(page, 'Overdue').getByText(/Overdue ·/)).toBeVisible();
});

test('the list filters by assignee, priority, project, client and search', async ({
  page,
}, info) => {
  test.skip(info.project.name === 'phone', 'one size is enough here');
  const acme = await seedClient('Acme Trading');
  const project = await seedProject({ name: 'Website redesign', clientId: acme });
  await seedTask({ title: 'Sitemap', projectId: project, priority: 'high' });
  await seedTask({
    title: 'Renewal call',
    clientId: await seedClient('Beta Labs'),
    assignee: 'admin',
  });
  await seedTask({ title: 'Tidy the drive' });
  await signIn(page, 'member');
  await page.goto('/tasks');
  const ALL = ['Sitemap', 'Renewal call', 'Tidy the drive'];
  const only = async (titles: string[]) => {
    for (const title of ALL) {
      await expect(row(page, title)).toHaveCount(titles.includes(title) ? 1 : 0);
    }
  };
  const choose = (name: string, label: string) => pick(page, name).selectOption({ label });

  await only(ALL);
  await choose('Filter by assignee', PEOPLE.admin.name);
  await only(['Renewal call']);
  await choose('Filter by assignee', 'Anyone');
  await only(ALL);
  await choose('Filter by priority', 'High');
  await only(['Sitemap']);
  await choose('Filter by priority', 'Any priority');
  await only(ALL);
  await choose('Filter by project', 'Website redesign');
  await only(['Sitemap']);
  await choose('Filter by project', 'All projects');
  await only(ALL);
  // Through its project.
  await choose('Filter by client', 'Acme Trading');
  await only(['Sitemap']);
  await choose('Filter by client', 'All clients');
  await only(ALL);
  await page.getByRole('searchbox', { name: 'Search tasks' }).fill('drive');
  await page.keyboard.press('Enter');
  await only(['Tidy the drive']);
});

test('a member deletes a task they created, but not a colleague’s', async ({ page }) => {
  const mine = await seedTask({ title: 'Mine to delete' });
  const theirs = await seedTask({ title: 'Made by Ada' }, 'admin');
  await signIn(page, 'member');
  await page.goto(`/tasks/${theirs}`);
  await expect(page.getByRole('heading', { name: 'Made by Ada' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Delete', exact: true })).toHaveCount(0);

  await page.goto('/tasks');
  await row(page, 'Mine to delete').click();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await page.getByRole('button', { name: 'Delete task' }).click();
  await expect(page).toHaveURL(/\/tasks$/);
  await expect(row(page, 'Mine to delete')).toHaveCount(0);
  await page.goto(`/tasks/${mine}`);
  await expect(page.getByText("This page doesn't exist")).toBeVisible();
});

test('when the server cannot be reached, a click and a save say so and lose nothing', async ({
  page,
}) => {
  const id = await seedTask({ title: 'Call the client back' });
  await signIn(page, 'member');
  await page.goto('/tasks');
  await row(page, 'Call the client back').click();
  await expect(page).toHaveURL(TASK_ADDRESS);
  await box(page, 'Description').fill('Half typed note');
  const restore = await cutOffActions(page);
  await save(page).click();
  await expect(shown(page.getByText(NOT_REACHED))).toBeVisible();
  await expect(box(page, 'Description')).toHaveValue('Half typed note');
  await restore();
  await save(page).click();
  await expect(page.getByText('Saved.')).toBeVisible();

  await page.goto('/tasks');
  await cutOffActions(page);
  await page.getByRole('button', { name: 'Mark done: Call the client back' }).click();
  await expect(shown(page.getByText(NOT_REACHED))).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Mark done: Call the client back' }),
  ).toBeVisible();
  expect((await getTask(await viewerOf('member'), id)).status).toBe('todo');
});

test('saving one field of a task does not undo a colleague’s change to another', async ({
  browser,
  baseURL,
}) => {
  const id = await seedTask({ title: 'Call the client back' });
  const mo = await (await browser.newContext({ baseURL })).newPage();
  await signIn(mo, 'member');
  await mo.goto(`/tasks/${id}`);
  await expect(mo.getByRole('heading', { name: 'Call the client back' })).toBeVisible();

  const ada = await (await browser.newContext({ baseURL })).newPage();
  await signIn(ada, 'admin');
  await ada.goto(`/tasks/${id}`);
  await pick(ada, 'Priority').selectOption({ label: 'High' });
  await save(ada).click();
  await expect(ada.getByText('Saved.')).toBeVisible();

  // Mo's page still shows the old priority; Mo changes only the description.
  await box(mo, 'Description').fill('Ask about the invoice');
  await save(mo).click();
  await expect(mo.getByText('Saved.')).toBeVisible();
  const stored = await getTask(await viewerOf('member'), id);
  expect(stored.priority).toBe('high');
  expect(stored.description).toBe('Ask about the invoice');
});

test('a task keeps an assignee who was deactivated later, and offers them to nobody new', async ({
  page,
}) => {
  const id = await seedTask({ title: 'Handover notes', assignee: 'member' }, 'admin');
  await deactivatePerson(await viewerOf('admin'), (await viewerOf('member')).id);
  await signIn(page, 'admin');
  await page.goto(`/tasks/${id}`);
  await expect(pick(page, 'Assigned to').locator('option:checked')).toHaveText(
    `${PEOPLE.member.name} (deactivated)`,
  );
  await box(page, 'Description').fill('Still theirs');
  await save(page).click();
  await expect(page.getByText('Saved.')).toBeVisible();

  await page.goto('/tasks/new');
  await expect(box(page, 'Title')).toBeVisible();
  await expect(
    pick(page, 'Assigned to').locator('option').filter({ hasText: PEOPLE.member.name }),
  ).toHaveCount(0);
});

test('a malformed or unknown task address shows not-found inside the app', async ({ page }) => {
  await signIn(page, 'member');
  for (const address of [
    '/tasks/not-a-uuid',
    '/tasks/00000000-0000-4000-8000-000000000000',
    '/my-work/not-a-uuid',
    '/tasks?project=not-a-uuid',
  ]) {
    await page.goto(address);
    await expect(page.getByText("This page doesn't exist")).toBeVisible();
    await expect(page.getByRole('link', { name: 'Rapid Tech CRM' })).toBeVisible();
  }
});

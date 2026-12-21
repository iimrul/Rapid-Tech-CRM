import { expect, test } from '@playwright/test';
import { addDays } from '@/lib/dates';
import { getLead } from '@/server/leads/service';
import { getProject } from '@/server/projects/service';
import {
  e2eToday,
  reseed,
  seedClient,
  seedLead,
  seedProject,
  seedTask,
  shown,
  signIn,
  viewerOf,
} from './helpers';

test.beforeEach(reseed);

// A number that would not turn up by chance, written every way an amount can be.
const TRACE = /8[,.]?642[,.]?097|864209753/;

test('no page and no data sent to a member contains a budget or an estimated value', async ({
  page,
}) => {
  const acme = await seedClient('Acme Trading');
  const project = await seedProject(
    {
      name: 'Website redesign',
      clientId: acme,
      dueDate: addDays(e2eToday(), 4),
      budget: '8,642,097.53',
    },
    'admin',
  );
  const task = await seedTask({ title: 'Draft the sitemap', projectId: project });
  // A lead worth the same, won into the client, with a follow-up task.
  const lead = await seedLead(
    {
      contactName: 'Sara Khan',
      company: 'Bright Bakery',
      estimatedValue: '8,642,097.53',
      clientId: acme,
    },
    'admin',
  );
  const followUp = await seedTask({ title: 'Send the proposal', leadId: lead });

  // Everything the browser is sent: pages, and the data Next.js sends when
  // moving around inside the app or answering an action. Hidden by styling
  // would still be found here.
  const bodies: Promise<string>[] = [];
  page.on('response', (response) => {
    if (/text|json|x-component|javascript/.test(response.headers()['content-type'] ?? '')) {
      bodies.push(response.text().catch(() => ''));
    }
  });

  await signIn(page, 'member');
  for (const address of [
    '/home',
    '/my-work',
    `/my-work/${task}`,
    '/projects',
    `/projects/${project}`,
    `/projects/${project}?tab=tasks`,
    `/projects/${project}?tab=activity`,
    '/projects/new',
    '/tasks',
    `/tasks/${task}`,
    '/tasks/new',
    `/tasks/${followUp}`,
    '/leads',
    '/leads?show=all',
    `/leads/${lead}`,
    `/leads/${lead}?tab=tasks`,
    `/leads/${lead}?tab=activity`,
    '/leads/new',
    `/clients/${acme}`,
    `/clients/${acme}?tab=projects`,
    `/clients/${acme}?tab=tasks`,
    `/clients/${acme}?tab=activity`,
    '/search?q=website',
    '/search?q=bright',
    // The first digits of the amount. (The page shows the search term back,
    // so the term itself must not be the whole number looked for below.)
    '/search?q=864209',
  ]) {
    await page.goto(address);
    await expect(page.getByRole('link', { name: 'Rapid Tech CRM' }), address).toBeVisible();
    await expect(page.getByText(/budget/i), address).toHaveCount(0);
    await expect(page.getByText(/estimated/i), address).toHaveCount(0);
    expect(await page.content(), address).not.toMatch(TRACE);
  }

  // Moving around inside the app fetches data instead of pages; an action answers with data too.
  await page.goto('/projects');
  await page.getByRole('link', { name: /Website redesign/ }).click();
  const design = page
    .getByRole('list', { name: 'Stage' })
    .getByRole('button', { name: 'Design', exact: true });
  await design.click();
  await expect(design).toHaveAttribute('aria-current', 'step');
  await shown(page.getByLabel('Description')).fill('Edited by a member');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('Saved.')).toBeVisible();

  // The same on a lead's page: reopening it on the stage bar, then a save.
  await page.goto('/leads?show=all');
  await page.getByRole('link', { name: /Bright Bakery/ }).click();
  const contacted = page
    .getByRole('list', { name: 'Stage' })
    .getByRole('button', { name: 'Contacted', exact: true });
  await contacted.click();
  await expect(contacted).toHaveAttribute('aria-current', 'step');
  await shown(page.getByLabel('Notes')).fill('Called by a member');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(shown(page.getByText('Saved.'))).toBeVisible();

  const received = await Promise.all(bodies);
  expect(received.length).toBeGreaterThan(20);
  for (const body of received) expect(body).not.toMatch(TRACE);

  // The member's save did not touch it.
  expect((await getProject(await viewerOf('admin'), project)).budget).toBe(864209753);
  expect((await getLead(await viewerOf('admin'), lead)).estimatedValue).toBe(864209753);
});

test('the same pages do show the budget to an admin', async ({ page }) => {
  const project = await seedProject(
    {
      name: 'Website redesign',
      clientId: await seedClient('Acme Trading'),
      budget: '8,642,097.53',
    },
    'admin',
  );
  await signIn(page, 'admin');
  await page.goto(`/projects/${project}`);
  await expect(page.getByRole('textbox', { name: 'Budget', exact: true })).toHaveValue(
    '8,642,097.53',
  );
});

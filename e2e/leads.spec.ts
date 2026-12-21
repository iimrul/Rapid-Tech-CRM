import { expect, test, type Page } from '@playwright/test';
import { PEOPLE } from './fixtures';
import {
  openAndChoose,
  reseed,
  seedClient,
  seedLead,
  shown,
  signIn,
  tab,
  viewerOf,
} from './helpers';

test.beforeEach(reseed);

const LEAD_ADDRESS = /\/leads\/[0-9a-f-]{36}$/;
const VALUE = '8,642,097.53';

const stage = (page: Page, name: string) =>
  page.getByRole('list', { name: 'Stage' }).getByRole('button', { name, exact: true });
const facts = (page: Page) => page.getByRole('group', { name: 'Lead facts' });
const box = (page: Page, name: string) => page.getByRole('textbox', { name, exact: true });
const pick = (page: Page, name: string) => page.getByRole('combobox', { name, exact: true });
const save = (page: Page) => page.getByRole('button', { name: 'Save', exact: true });
/** The leads at one stage in the list: a region named after the stage. */
const group = (page: Page, name: string) => page.getByRole('region', { name, exact: true });
const STAGE_GROUPS = /^(New|Contacted|Proposal sent|Won|Lost)$/;

test('a lead added with New lead is listed under New and opens', async ({ page }, info) => {
  await signIn(page, 'member');
  await page.goto('/leads');
  await expect(page.getByText('No leads yet.')).toBeVisible();
  await page.getByRole('link', { name: 'New lead' }).click();
  await expect(page).toHaveURL(/\/leads\/new$/);

  await box(page, 'Contact name').fill('Sara Khan');
  await box(page, 'Company').fill('Bright Bakery');
  await box(page, 'Email').fill('sara@bright.example');
  await pick(page, 'Source').selectOption({ label: 'Referral' });
  await page.getByRole('checkbox', { name: 'Marketing & design' }).check();
  await expect(pick(page, 'Owner').locator('option:checked')).toHaveText(PEOPLE.member.name);
  await page.getByRole('button', { name: 'Create lead' }).click();
  // The first lead page of a run is also built by the dev server here.
  await expect(page).toHaveURL(LEAD_ADDRESS, { timeout: 60_000 });

  await expect(page.getByRole('heading', { name: 'Bright Bakery' })).toBeVisible();
  await expect(stage(page, 'New')).toHaveAttribute('aria-current', 'step');
  await expect(facts(page).getByText('Sara Khan')).toBeVisible();
  await expect(facts(page).getByText('Referral')).toBeVisible();
  // Kept for comparing the page with the design by eye.
  await page.screenshot({ path: `test-results/lead-${info.project.name}.png`, fullPage: true });

  // On a phone the list is a screen of its own, not shown beside the lead.
  const onPhone = info.project.name === 'phone';
  if (onPhone) await page.goto('/leads');
  const card = group(page, 'New').getByRole('link', { name: /Bright Bakery/ });
  if (!onPhone) await expect(card).toHaveAttribute('aria-current', 'true');
  await expect(card).toContainText('Sara Khan');
  await expect(card).toContainText('Marketing & design');
});

test('the list groups by stage and shows Won and Lost only with All leads', async ({ page }) => {
  await seedLead({ contactName: 'Nadia Islam', stage: 'proposal_sent' });
  await seedLead({ contactName: 'Omar Faruk', stage: 'contacted' });
  await seedLead({ contactName: 'Rafi Ahmed' });
  await seedLead({ contactName: 'Sara Khan', company: 'Bright Bakery', stage: 'won' });
  await seedLead({ contactName: 'Tariq Hasan', stage: 'lost' });
  await signIn(page, 'member');
  await page.goto('/leads');

  const groups = page.getByRole('region', { name: STAGE_GROUPS });
  await expect(groups).toHaveCount(3);
  expect(
    await groups.evaluateAll((all) => all.map((element) => element.getAttribute('aria-label'))),
  ).toEqual(['New', 'Contacted', 'Proposal sent']);
  await expect(group(page, 'New').getByRole('link', { name: /Rafi Ahmed/ })).toBeVisible();
  await expect(group(page, 'Contacted').getByRole('link', { name: /Omar Faruk/ })).toBeVisible();
  await expect(group(page, 'New')).toContainText('1');

  await page
    .getByRole('navigation', { name: 'Show leads' })
    .getByRole('link', { name: 'All leads' })
    .click();
  await expect(page).toHaveURL(/show=all/);
  await expect(groups).toHaveCount(5);
  await expect(group(page, 'Won').getByRole('link', { name: /Bright Bakery/ })).toBeVisible();
  await expect(group(page, 'Lost').getByRole('link', { name: /Tariq Hasan/ })).toBeVisible();
});

test('the owner and kind-of-work filters narrow the list', async ({ page }) => {
  const admin = await viewerOf('admin');
  await seedLead({ contactName: 'Nadia Islam', services: ['web_software'] });
  await seedLead({ contactName: 'Omar Faruk', ownerId: admin.id, services: ['it_support'] });
  await signIn(page, 'member');
  await page.goto('/leads');

  await pick(page, 'Filter by owner').selectOption({ label: PEOPLE.admin.name });
  await expect(page).toHaveURL(/owner=/);
  await expect(shown(page.getByRole('link', { name: /Omar Faruk/ }))).toBeVisible();
  await expect(page.getByRole('link', { name: /Nadia Islam/ })).toHaveCount(0);

  await pick(page, 'Filter by kind of work').selectOption({ label: 'Websites & software' });
  await expect(page).toHaveURL(/type=web_software/);
  await expect(shown(page.getByText('No leads match.'))).toBeVisible();

  await pick(page, 'Filter by owner').selectOption({ label: 'Anyone' });
  await expect(shown(page.getByRole('link', { name: /Nadia Islam/ }))).toBeVisible();
  await expect(page.getByRole('link', { name: /Omar Faruk/ })).toHaveCount(0);
});

test('moving a lead along the stage bar shows on its timeline', async ({ page }) => {
  const id = await seedLead({ contactName: 'Sara Khan', company: 'Bright Bakery' });
  await signIn(page, 'member');
  await page.goto(`/leads/${id}`);
  await stage(page, 'Contacted').click();
  await expect(stage(page, 'Contacted')).toHaveAttribute('aria-current', 'step');
  await stage(page, 'Proposal sent').click();
  await expect(stage(page, 'Proposal sent')).toHaveAttribute('aria-current', 'step');
  await expect(facts(page).getByText('Proposal sent', { exact: true })).toBeVisible();

  await tab(page, 'Activity').click();
  const timeline = page.getByRole('list', { name: 'Activity' });
  await expect(
    timeline.getByText('moved Bright Bakery from Contacted to Proposal sent'),
  ).toBeVisible();
  await expect(timeline.getByText('moved Bright Bakery from New to Contacted')).toBeVisible();
  await expect(timeline.getByText('added lead Bright Bakery')).toBeVisible();
});

test('losing a lead asks why, shows the reason, and moving it back reopens it', async ({
  page,
}) => {
  const id = await seedLead({ contactName: 'Sara Khan', company: 'Bright Bakery', stage: 'contacted' });
  await signIn(page, 'member');
  await page.goto(`/leads/${id}`);
  const dialog = page.getByRole('dialog', { name: 'Mark this lead as lost' });
  const reason = dialog.getByRole('textbox', { name: 'Why was it lost?' });
  await openAndChoose(stage(page, 'Lost'), reason);

  await reason.fill('   ');
  await dialog.getByRole('button', { name: 'Mark as lost' }).click();
  await expect(dialog.getByText('Say why the lead was lost.')).toBeVisible();
  await reason.fill('Chose a cheaper agency');
  await dialog.getByRole('button', { name: 'Mark as lost' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(stage(page, 'Lost')).toHaveAttribute('aria-current', 'step');
  await expect(shown(page.getByText('Chose a cheaper agency'))).toBeVisible();

  await stage(page, 'Contacted').click();
  await expect(stage(page, 'Contacted')).toHaveAttribute('aria-current', 'step');
  await expect(shown(page.getByText('Chose a cheaper agency'))).toHaveCount(0);
  await tab(page, 'Activity').click();
  await expect(
    page.getByRole('list', { name: 'Activity' }).getByText('moved Bright Bakery from Lost to Contacted'),
  ).toBeVisible();
});

test('winning into a new client creates the client with its contact, and each links to the other', async ({
  page,
}) => {
  const id = await seedLead({
    contactName: 'Sara Khan',
    company: 'Bright Bakery',
    email: 'sara@bright.example',
    stage: 'proposal_sent',
  });
  await signIn(page, 'member');
  await page.goto(`/leads/${id}`);
  const dialog = page.getByRole('dialog', { name: 'Win this lead' });
  const fresh = dialog.getByRole('radio', { name: 'A new client' });
  await openAndChoose(stage(page, 'Won'), fresh);
  await expect(fresh).toBeChecked();
  await expect(dialog.getByRole('textbox', { name: 'Client name' })).toHaveValue('Bright Bakery');
  await expect(dialog.getByRole('textbox', { name: 'Contact name' })).toHaveValue('Sara Khan');
  await expect(dialog.getByRole('textbox', { name: 'Email' })).toHaveValue('sara@bright.example');
  await dialog.getByRole('button', { name: 'Mark as won' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(stage(page, 'Won')).toHaveAttribute('aria-current', 'step');

  await facts(page).getByRole('link', { name: 'Bright Bakery' }).click();
  await expect(page).toHaveURL(/\/clients\/[0-9a-f-]{36}$/);
  await expect(page.getByRole('heading', { name: 'Bright Bakery' })).toBeVisible();
  await expect(shown(page.getByText('sara@bright.example'))).toBeVisible();
  // The client's timeline leads back to the lead.
  await tab(page, 'Activity').click();
  await page
    .getByRole('list', { name: 'Activity' })
    .getByRole('link', { name: /moved Bright Bakery from Proposal sent to Won/ })
    .click();
  await expect(page).toHaveURL(new RegExp(`/leads/${id}$`));
});

test("winning into an existing client offers the lead's contact as a new contact", async ({
  page,
}) => {
  const acme = await seedClient('Acme Trading', { contactName: 'Nadia Islam' });
  await seedClient('Dormant Co', { status: 'inactive' });
  const id = await seedLead({ contactName: 'Sara Khan', company: 'Acme Trading', stage: 'contacted' });
  await signIn(page, 'member');
  await page.goto(`/leads/${id}`);
  const dialog = page.getByRole('dialog', { name: 'Win this lead' });
  await openAndChoose(stage(page, 'Won'), dialog.getByRole('radio', { name: 'An existing client' }));
  // A search box: the inactive client is not offered, and typing narrows the matches.
  const client = dialog.getByRole('combobox', { name: 'Client' });
  const matches = dialog.getByRole('listbox', { name: 'Client' });
  await client.click();
  await expect(matches.getByRole('option')).toHaveText(['Acme Trading']);
  await client.fill('acm');
  await matches.getByRole('option', { name: 'Acme Trading' }).click();
  await expect(client).toHaveValue('Acme Trading');
  await expect(matches).toHaveCount(0);
  await expect(dialog.getByRole('checkbox', { name: 'Add Sara Khan as a contact' })).toBeChecked();
  await dialog.getByRole('button', { name: 'Mark as won' }).click();
  await expect(dialog).toHaveCount(0);

  await facts(page).getByRole('link', { name: 'Acme Trading' }).click();
  await expect(page).toHaveURL(new RegExp(`/clients/${acme}$`));
  const contacts = page.getByRole('region', { name: 'Contacts' });
  await expect(contacts.getByText('Sara Khan')).toBeVisible();
  await expect(contacts.getByText('Nadia Islam')).toBeVisible();
});

test("a won lead's client can be changed, and its activity moves with it", async ({ page }) => {
  await seedClient('Acme Trading');
  const right = await seedClient('Bright Bakery');
  await seedClient('Bright Lights');
  const id = await seedLead({
    contactName: 'Sara Khan',
    company: 'Bright Bakery',
    clientId: await seedClient('Acme Traders'),
    stage: 'won',
  });
  await signIn(page, 'member');
  await page.goto(`/leads/${id}`);
  await expect(facts(page).getByRole('link', { name: 'Acme Traders' })).toBeVisible();

  await page.getByRole('button', { name: 'Change client' }).click();
  const dialog = page.getByRole('dialog', { name: 'Change the client' });
  await expect(dialog.getByRole('radio', { name: 'An existing client' })).toBeChecked();
  const client = dialog.getByRole('combobox', { name: 'Client' });
  const matches = dialog.getByRole('listbox', { name: 'Client' });
  await client.click();
  // Its own client is not offered.
  await expect(matches.getByRole('option')).toHaveText([
    'Acme Trading',
    'Bright Bakery',
    'Bright Lights',
  ]);
  await client.fill('bri');
  await expect(matches.getByRole('option')).toHaveText(['Bright Bakery', 'Bright Lights']);
  // Escape closes the matches, not the dialog.
  await client.press('Escape');
  await expect(matches).toHaveCount(0);
  await expect(dialog).toBeVisible();
  // Every word typed must match: then the keyboard picks it.
  await client.fill('bri bak');
  await expect(matches.getByRole('option')).toHaveText(['Bright Bakery']);
  await client.press('Enter');
  await expect(client).toHaveValue('Bright Bakery');
  await dialog.getByRole('checkbox', { name: 'Add Sara Khan as a contact' }).uncheck();
  await dialog.getByRole('button', { name: 'Change client' }).click();
  await expect(dialog).toHaveCount(0);

  await facts(page).getByRole('link', { name: 'Bright Bakery' }).click();
  await expect(page).toHaveURL(new RegExp(`/clients/${right}$`));
  await tab(page, 'Activity').click();
  const lines = page.getByRole('list', { name: 'Activity' });
  await expect(
    lines.getByText('changed the client of Bright Bakery from Acme Traders to Bright Bakery'),
  ).toBeVisible();
  await expect(lines.getByText('moved Bright Bakery from New to Won')).toBeVisible();
});

test('a reopened won lead is won again into the same client after one confirmation', async ({
  page,
}) => {
  const acme = await seedClient('Acme Trading');
  const id = await seedLead({ contactName: 'Sara Khan', clientId: acme, stage: 'proposal_sent' });
  await signIn(page, 'member');
  await page.goto(`/leads/${id}`);
  await expect(facts(page).getByRole('link', { name: 'Acme Trading' })).toBeVisible();

  const confirm = page.getByRole('alertdialog', { name: 'Mark this lead as won?' });
  await openAndChoose(stage(page, 'Won'), confirm.getByText('It stays linked to Acme Trading.'));
  await confirm.getByRole('button', { name: 'Mark as won' }).click();
  await expect(stage(page, 'Won')).toHaveAttribute('aria-current', 'step');
  await expect(page.getByRole('dialog', { name: 'Win this lead' })).toHaveCount(0);

  await page.goto('/clients');
  await expect(shown(page.getByRole('link', { name: /Acme Trading/ }))).toHaveCount(1);
  await expect(page.getByRole('link', { name: /Sara Khan/ })).toHaveCount(0);
});

test('a member sees no estimated value and no Delete; an admin sees both', async ({ page }) => {
  const id = await seedLead(
    { contactName: 'Sara Khan', company: 'Bright Bakery', estimatedValue: '8642097.53' },
    'admin',
  );
  await signIn(page, 'member');
  await page.goto(`/leads/${id}`);
  await expect(page.getByRole('heading', { name: 'Bright Bakery' })).toBeVisible();
  await expect(page.getByLabel('Estimated value')).toHaveCount(0);
  await expect(page.getByText(/Estimated|8,642,097/)).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Delete', exact: true })).toHaveCount(0);
  await page.goto('/leads/new');
  await expect(box(page, 'Contact name')).toBeVisible();
  await expect(page.getByLabel('Estimated value')).toHaveCount(0);

  await page.context().clearCookies();
  await signIn(page, 'admin');
  await page.goto(`/leads/${id}`);
  await expect(box(page, 'Estimated value')).toHaveValue(VALUE);
  await openAndChoose(
    page.getByRole('button', { name: 'Delete', exact: true }),
    page.getByText('The lead, its tasks, and their comments and files will be removed. This cannot be undone.'),
  );
  await page.getByRole('button', { name: 'Delete lead' }).click();
  await expect(page).toHaveURL(/\/leads$/);
  await expect(page.getByRole('link', { name: /Bright Bakery/ })).toHaveCount(0);
});

test('typing in the details survives a stage click and a look at another tab', async ({ page }) => {
  const id = await seedLead({ contactName: 'Sara Khan', company: 'Bright Bakery' });
  await signIn(page, 'member');
  await page.goto(`/leads/${id}`);
  await shown(page.getByLabel('Notes')).fill('Wants a quote by Friday');
  await page.getByRole('checkbox', { name: 'IT services & support' }).check();
  // The stage click gives the page fresh data.
  await stage(page, 'Contacted').click();
  await expect(stage(page, 'Contacted')).toHaveAttribute('aria-current', 'step');
  await expect(shown(page.getByLabel('Notes'))).toHaveValue('Wants a quote by Friday');

  await tab(page, 'Activity').click();
  await expect(page.getByRole('list', { name: 'Activity' })).toBeVisible();
  await expect(save(page)).toHaveCount(0);
  await tab(page, 'Summary').click();
  await expect(shown(page.getByLabel('Notes'))).toHaveValue('Wants a quote by Friday');
  await save(page).click();
  await expect(page.getByText('Saved.')).toBeVisible();

  await page.reload();
  await expect(page.getByLabel('Notes')).toHaveValue('Wants a quote by Friday');
  await expect(page.getByRole('checkbox', { name: 'IT services & support' })).toBeChecked();
  await expect(page.getByRole('checkbox', { name: 'Websites & software' })).not.toBeChecked();
  await expect(stage(page, 'Contacted')).toHaveAttribute('aria-current', 'step');
});

test('a follow-up task started from the lead is linked to it and listed on its Tasks tab', async ({
  page,
}) => {
  const id = await seedLead({ contactName: 'Sara Khan', company: 'Bright Bakery' });
  await signIn(page, 'member');
  await page.goto(`/leads/${id}`);
  await page.getByRole('link', { name: 'New task' }).click();
  await expect(page).toHaveURL(/\/tasks\/new\?lead=/);
  await expect(pick(page, 'Linked to').locator('option:checked')).toHaveText('Lead · Bright Bakery');
  await box(page, 'Title').fill('Send the quote');
  await page.getByRole('button', { name: 'Create task' }).click();
  await expect(page).toHaveURL(/\/tasks\/[0-9a-f-]{36}/);

  await page.goto(`/leads/${id}`);
  await tab(page, 'Tasks').click();
  await expect(shown(page.getByRole('link', { name: /Send the quote/ }))).toBeVisible();
});

test('an unknown lead address shows the not-found page', async ({ page }) => {
  await signIn(page, 'member');
  for (const address of ['/leads/not-a-uuid', '/leads/00000000-0000-4000-8000-000000000000']) {
    await page.goto(address);
    await expect(page.getByText("This page doesn't exist")).toBeVisible();
    await expect(page.getByRole('link', { name: 'Rapid Tech CRM' })).toBeVisible();
  }
});

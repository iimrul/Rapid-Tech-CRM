import { expect, test, type Page } from '@playwright/test';
import { PEOPLE } from './fixtures';
import {
  cutOffActions,
  openAndChoose,
  reseed,
  seedClient,
  seedLead,
  seedProject,
  seedTask,
  shown,
  signIn,
  tab,
} from './helpers';

test.beforeEach(reseed);

const CLIENT_ADDRESS = /\/clients\/[0-9a-f-]{36}$/;

const newClient = async (page: Page, name: string, contact?: string) => {
  await page.goto('/clients/new');
  await page.getByLabel('Name', { exact: true }).first().fill(name);
  if (contact) {
    await page.getByRole('group', { name: 'First contact' }).getByLabel('Name').fill(contact);
  }
  await page.getByRole('button', { name: 'Create client' }).click();
  await expect(page).toHaveURL(CLIENT_ADDRESS);
};

const contactsOf = (page: Page) => page.getByRole('region', { name: 'Contacts' });
const contactRow = (page: Page, name: string) =>
  contactsOf(page).getByRole('listitem').filter({ hasText: name });

test('create a client with a first contact', async ({ page }) => {
  await signIn(page, 'member');
  await newClient(page, 'Acme Trading', 'Nadia Islam');
  await expect(page.getByRole('heading', { name: 'Acme Trading' })).toBeVisible();
  await expect(contactsOf(page).getByText('Nadia Islam')).toBeVisible();
  await expect(contactsOf(page).getByText('Main contact')).toBeVisible();
});

test('the new-client form suggests you as the owner', async ({ page }) => {
  await signIn(page, 'member');
  await page.goto('/clients/new');
  await expect(page.getByLabel('Owner').locator('option:checked')).toHaveText(PEOPLE.member.name);
});

test('a double click creates one client', async ({ page }) => {
  await signIn(page, 'member');
  await page.goto('/clients/new');
  await page.getByLabel('Name', { exact: true }).first().fill('Solo Ltd');
  await page.getByRole('button', { name: 'Create client' }).dblclick();
  await expect(page).toHaveURL(CLIENT_ADDRESS);
  await page.goto('/clients');
  await expect(page.getByRole('link', { name: /Solo Ltd/ })).toHaveCount(1);
});

test('the form says what to fix and keeps what was typed', async ({ page }) => {
  await signIn(page, 'member');
  await page.goto('/clients/new');
  await page.getByLabel('Name', { exact: true }).first().fill('Acme Trading');
  await page.getByLabel('Website').fill('not a web address');
  const firstContact = page.getByRole('group', { name: 'First contact' });
  await firstContact.getByLabel('Email').fill('nadia@acme.example');
  await page.getByRole('button', { name: 'Create client' }).click();

  await expect(page.getByText('Enter a web address, like example.com.')).toBeVisible();
  await expect(page.getByText('Enter the contact’s name.')).toBeVisible();
  await expect(page.getByLabel('Name', { exact: true }).first()).toHaveValue('Acme Trading');
  await expect(firstContact.getByLabel('Email')).toHaveValue('nadia@acme.example');
  await expect(page).toHaveURL(/\/clients\/new$/);

  await page.goto('/clients');
  await expect(page.getByRole('link', { name: /Acme Trading/ })).toHaveCount(0);
});

test('after a client is created, the new-client form is empty and works again', async ({
  page,
}) => {
  await signIn(page, 'member');
  await newClient(page, 'Acme Trading', 'Nadia Islam');
  // Without leaving the app: the form page from a moment ago is still held.
  await page.getByRole('button', { name: 'New', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Client' }).click();
  await expect(page).toHaveURL(/\/clients\/new$/);
  const name = page.getByRole('textbox', { name: 'Name', exact: true }).first();
  await expect(name).toHaveValue('');
  await expect(
    page.getByRole('group', { name: 'First contact' }).getByRole('textbox', { name: 'Name' }),
  ).toHaveValue('');
  await name.fill('Second Co');
  await page.getByRole('button', { name: 'Create client' }).click();
  await expect(page.getByRole('heading', { name: 'Second Co' })).toBeVisible();
});

test('a dialog left open does not follow you, and is closed when you come back', async ({
  page,
}) => {
  await signIn(page, 'member');
  await newClient(page, 'Acme Trading');
  await page.goto('/clients');
  await page.getByRole('link', { name: /Acme Trading/ }).click();
  await expect(page).toHaveURL(CLIENT_ADDRESS);
  await page.getByRole('button', { name: 'Add contact' }).click();
  await page.getByRole('dialog').getByLabel('Name').fill('Half typed');

  await page.goBack();
  await expect(page).toHaveURL(/\/clients$/);
  await expect(page.getByRole('dialog')).toHaveCount(0);

  await page.goForward();
  await expect(page).toHaveURL(CLIENT_ADDRESS);
  await expect(page.getByRole('heading', { name: 'Acme Trading' })).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('a contact being edited is put away too when you leave the page', async ({ page }) => {
  await signIn(page, 'member');
  await newClient(page, 'Acme Trading', 'Nadia Islam');
  await page.goto('/clients');
  await page.getByRole('link', { name: /Acme Trading/ }).click();
  await expect(page).toHaveURL(CLIENT_ADDRESS);
  await page.getByRole('button', { name: 'Actions for Nadia Islam' }).click();
  await page.getByRole('menuitem', { name: 'Edit' }).click();
  await expect(page.getByRole('dialog', { name: 'Edit contact' })).toBeVisible();

  await page.goBack();
  await expect(page).toHaveURL(/\/clients$/);
  await page.goForward();
  await expect(page).toHaveURL(CLIENT_ADDRESS);
  await expect(page.getByRole('heading', { name: 'Acme Trading' })).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test("a client's name is not cut short in the header, on a phone either", async ({ page }) => {
  await signIn(page, 'member');
  await newClient(page, 'Acme Trading');
  const heading = page.getByRole('heading', { name: 'Acme Trading' });
  await expect(heading).toBeVisible();
  expect(await heading.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
});

test('edit company details', async ({ page }) => {
  await signIn(page, 'member');
  await newClient(page, 'Acme Trading');
  await shown(page.getByLabel('Industry')).fill('Retail');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('Saved.')).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('Industry')).toHaveValue('Retail');
});

test('a saved website gains https:// and becomes a link', async ({ page }) => {
  await signIn(page, 'member');
  await newClient(page, 'Acme Trading');
  await shown(page.getByLabel('Website')).fill('  acme.example ');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('Saved.')).toBeVisible();
  await expect(shown(page.getByLabel('Website'))).toHaveValue('https://acme.example');
  await expect(page.getByRole('link', { name: 'acme.example' })).toHaveAttribute(
    'href',
    'https://acme.example',
  );
});

test('a wrong value on Save is explained and nothing is changed', async ({ page }) => {
  await signIn(page, 'member');
  await newClient(page, 'Acme Trading');
  await shown(page.getByLabel('Industry')).fill('Retail');
  await shown(page.getByLabel('Website')).fill('javascript:alert(1)');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('Enter a web address, like example.com.')).toBeVisible();
  await expect(shown(page.getByLabel('Industry'))).toHaveValue('Retail');
  await page.reload();
  await expect(page.getByLabel('Industry')).toHaveValue('');
  await expect(page.getByLabel('Website')).toHaveValue('');
});

test('search and status filter', async ({ page }, info) => {
  test.skip(info.project.name === 'phone', 'list and detail are separate screens on a phone');
  await signIn(page, 'member');
  await newClient(page, 'Acme Trading');
  await newClient(page, 'Beta Labs');
  await page.getByRole('searchbox', { name: 'Search clients' }).fill('beta');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('link', { name: /Beta Labs/ })).toBeVisible();
  await expect(page.getByRole('link', { name: /Acme Trading/ })).toHaveCount(0);
  // The open client stays open while the list is searched.
  await expect(page).toHaveURL(/\/clients\/[0-9a-f-]{36}\?q=beta$/);
  await expect(page.getByRole('heading', { name: 'Beta Labs' })).toBeVisible();

  await page.getByRole('searchbox', { name: 'Search clients' }).fill('nobody by this name');
  await page.keyboard.press('Enter');
  await expect(shown(page.getByText('No clients match.'))).toBeVisible();
});

test('a client set inactive leaves the list and is found under Inactive', async ({ page }) => {
  await signIn(page, 'member');
  await newClient(page, 'Dormant Co');
  await page.getByRole('button', { name: 'Set inactive' }).click();
  await expect(page.getByRole('button', { name: 'Set active' })).toBeVisible();

  await page.goto('/clients');
  await expect(page.getByRole('link', { name: /Dormant Co/ })).toHaveCount(0);
  await page.getByRole('link', { name: 'Inactive', exact: true }).click();
  await expect(page).toHaveURL(/\/clients\?status=inactive$/);
  await expect(page.getByRole('link', { name: /Dormant Co/ })).toBeVisible();

  // Opening it from the filtered list keeps the filter.
  await page.getByRole('link', { name: /Dormant Co/ }).click();
  await expect(page).toHaveURL(/\/clients\/[0-9a-f-]{36}\?status=inactive$/);
  await page.getByRole('button', { name: 'Set active' }).click();
  await expect(page.getByRole('button', { name: 'Set inactive' })).toBeVisible();
});

test('contacts can be added, made main, edited and removed', async ({ page }, info) => {
  await signIn(page, 'member');
  await newClient(page, 'Acme Trading', 'Nadia Islam');
  const dialog = page.getByRole('dialog');

  await page.getByRole('button', { name: 'Add contact' }).click();
  await dialog.getByLabel('Name').fill('Omar Faruk');
  await dialog.getByLabel('Job title').fill('Buyer');
  await dialog.getByLabel('Email').fill('Omar@Acme.example');
  await dialog.getByRole('button', { name: 'Add contact' }).click();
  await expect(dialog).toBeHidden();

  const omar = contactRow(page, 'Omar Faruk');
  const nadia = contactRow(page, 'Nadia Islam');
  await expect(omar.getByText('Buyer')).toBeVisible();
  await expect(omar.getByText('omar@acme.example')).toBeVisible();
  await expect(nadia.getByText('Main contact')).toBeVisible();
  await expect(omar.getByText('Main contact')).toHaveCount(0);
  // Kept for comparing the client screen with the design by eye.
  await page.screenshot({ path: `test-results/client-${info.project.name}.png`, fullPage: true });

  await page.getByRole('button', { name: 'Actions for Omar Faruk' }).click();
  await page.getByRole('menuitem', { name: 'Make main contact' }).click();
  await expect(omar.getByText('Main contact')).toBeVisible();
  await expect(nadia.getByText('Main contact')).toHaveCount(0);

  await page.getByRole('button', { name: 'Actions for Nadia Islam' }).click();
  await page.getByRole('menuitem', { name: 'Edit' }).click();
  await expect(dialog.getByLabel('Name')).toHaveValue('Nadia Islam');
  await dialog.getByLabel('Phone').fill('01711 000000');
  await dialog.getByRole('button', { name: 'Save contact' }).click();
  await expect(dialog).toBeHidden();
  await expect(nadia.getByText('01711 000000')).toBeVisible();

  await page.getByRole('button', { name: 'Actions for Omar Faruk' }).click();
  await page.getByRole('menuitem', { name: 'Remove' }).click();
  await page.getByRole('button', { name: 'Remove contact' }).click();
  await expect(omar).toHaveCount(0);
  await expect(nadia.getByText('Main contact')).toBeVisible();
});

test('a contact needs a name', async ({ page }) => {
  await signIn(page, 'member');
  await newClient(page, 'Acme Trading');
  const dialog = page.getByRole('dialog');
  await page.getByRole('button', { name: 'Add contact' }).click();
  await dialog.getByLabel('Name').fill('   ');
  await dialog.getByLabel('Phone').fill('01711 000000');
  await dialog.getByRole('button', { name: 'Add contact' }).click();
  await expect(dialog.getByText('Enter the contact’s name.')).toBeVisible();
  await expect(dialog.getByLabel('Phone')).toHaveValue('01711 000000');
  await expect(contactsOf(page).getByRole('listitem')).toHaveCount(0);
});

test('a member has no Delete; an admin deletes after confirming', async ({ page }) => {
  await signIn(page, 'member');
  await newClient(page, 'Short Lived');
  await expect(page.getByRole('button', { name: 'Delete', exact: true })).toHaveCount(0);
  const url = page.url();
  await page.context().clearCookies();
  await signIn(page, 'admin');
  await page.goto(url);
  await openAndChoose(
    page.getByRole('button', { name: 'Delete', exact: true }),
    page.getByRole('button', { name: 'Delete client' }),
  );
  await expect(page).toHaveURL(/\/clients$/);
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
  await expect(page.getByRole('link', { name: /Short Lived/ })).toHaveCount(0);
  await page.goto(url);
  await expect(page.getByText("This page doesn't exist")).toBeVisible();
});

test('an owner who was deactivated later stays the owner when the client is saved', async ({
  page,
}) => {
  await signIn(page, 'admin');
  await page.goto('/clients/new');
  await page.getByLabel('Name', { exact: true }).first().fill('Owned Ltd');
  await page.getByLabel('Owner').selectOption({ label: PEOPLE.member.name });
  await page.getByRole('button', { name: 'Create client' }).click();
  await expect(page).toHaveURL(CLIENT_ADDRESS);
  const url = page.url();

  await page.goto('/team');
  await openAndChoose(
    page.getByRole('button', { name: `Actions for ${PEOPLE.member.name}` }),
    page.getByRole('menuitem', { name: 'Deactivate' }),
  );
  await page.getByRole('button', { name: 'Deactivate' }).click();
  await expect(page.getByText('Deactivated')).toBeVisible();

  await page.goto(url);
  await page.getByLabel('Industry').fill('Retail');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('Saved.')).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('Industry')).toHaveValue('Retail');
  await expect(page.getByLabel('Owner').locator('option:checked')).toHaveText(
    `${PEOPLE.member.name} (deactivated)`,
  );

  // Someone deactivated is not offered as the owner of a new client.
  await page.goto('/clients/new');
  await expect(
    page.getByLabel('Owner').locator('option').filter({ hasText: PEOPLE.member.name }),
  ).toHaveCount(0);
});

test('a malformed or unknown client address shows not-found inside the app', async ({ page }) => {
  await signIn(page, 'member');
  for (const id of ['not-a-uuid', '00000000-0000-4000-8000-000000000000']) {
    await page.goto(`/clients/${id}`);
    await expect(page.getByText("This page doesn't exist")).toBeVisible();
    await expect(page.getByRole('link', { name: 'Rapid Tech CRM' })).toBeVisible();
  }
});

const NOT_REACHED = /Could not reach the server/;

test('a save that cannot reach the server says so and keeps what was typed', async ({ page }) => {
  await signIn(page, 'member');
  await newClient(page, 'Acme Trading');
  const notes = shown(page.getByLabel('Notes about this client'));
  await notes.fill('Call back on Monday.');

  const restore = await cutOffActions(page);
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(shown(page.getByText(NOT_REACHED))).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Acme Trading' })).toBeVisible();
  await expect(notes).toHaveValue('Call back on Monday.');

  // Back in touch: the same Save goes through.
  await restore();
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('Saved.')).toBeVisible();
  await expect(page.getByText(NOT_REACHED)).toHaveCount(0);
  await page.reload();
  await expect(page.getByLabel('Notes about this client')).toHaveValue('Call back on Monday.');
});

test('the other client buttons say so too when the server cannot be reached', async ({ page }) => {
  await signIn(page, 'member');
  await newClient(page, 'Acme Trading', 'Nadia Islam');
  await page.getByRole('button', { name: 'Add contact' }).click();
  await page.getByRole('dialog').getByLabel('Name').fill('Omar Faruk');
  await page.getByRole('dialog').getByRole('button', { name: 'Add contact' }).click();
  await expect(contactRow(page, 'Omar Faruk')).toBeVisible();

  await cutOffActions(page);
  // A reload between steps, so each message seen is that step's own.
  await page.reload();
  await page.getByRole('button', { name: 'Set inactive' }).click();
  await expect(page.getByText(NOT_REACHED)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Set inactive' })).toBeVisible();

  await page.reload();
  await openAndChoose(
    page.getByRole('button', { name: 'Actions for Omar Faruk' }),
    page.getByRole('menuitem', { name: 'Make main contact' }),
  );
  await expect(page.getByText(NOT_REACHED)).toBeVisible();

  await page.reload();
  await openAndChoose(
    page.getByRole('button', { name: 'Actions for Omar Faruk' }),
    page.getByRole('menuitem', { name: 'Remove' }),
  );
  await page.getByRole('button', { name: 'Remove contact' }).click();
  await expect(page.getByText(NOT_REACHED)).toBeVisible();
  await expect(contactRow(page, 'Omar Faruk')).toBeVisible();

  // No reload here: this message is looked for inside the dialog only. (On the
  // development server, a dialog opened in the first instant after a reload
  // can be shut again by React's strict-mode double mount.)
  await page.getByRole('button', { name: 'Add contact' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Name').fill('Half Sent');
  await dialog.getByRole('button', { name: 'Add contact' }).click();
  await expect(dialog.getByText(NOT_REACHED)).toBeVisible();
  await expect(dialog.getByLabel('Name')).toHaveValue('Half Sent');
});

test('an admin’s Delete says so too when the server cannot be reached', async ({ page }) => {
  await signIn(page, 'admin');
  await newClient(page, 'Short Lived');
  const restore = await cutOffActions(page);
  await openAndChoose(
    page.getByRole('button', { name: 'Delete', exact: true }),
    page.getByRole('button', { name: 'Delete client' }),
  );
  await expect(shown(page.getByText(NOT_REACHED))).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Short Lived' })).toBeVisible();

  await restore();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Short Lived' })).toBeVisible();
});

test('a new client that cannot reach the server says so and keeps the form', async ({ page }) => {
  await signIn(page, 'member');
  await page.goto('/clients/new');
  await page.getByRole('textbox', { name: 'Name', exact: true }).first().fill('Solo Ltd');
  const restore = await cutOffActions(page);
  await page.getByRole('button', { name: 'Create client' }).click();
  await expect(page.getByText(NOT_REACHED)).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Name', exact: true }).first()).toHaveValue(
    'Solo Ltd',
  );

  await restore();
  await page.getByRole('button', { name: 'Create client' }).click();
  await expect(page).toHaveURL(CLIENT_ADDRESS);
  await page.goto('/clients');
  await expect(page.getByRole('link', { name: /Solo Ltd/ })).toHaveCount(1);
});

test('saving one field does not undo a colleague’s change to another', async ({
  browser,
  baseURL,
}) => {
  const mo = await (await browser.newContext({ baseURL })).newPage();
  await signIn(mo, 'member');
  await newClient(mo, 'Acme Trading');
  const address = mo.url();

  const ada = await (await browser.newContext({ baseURL })).newPage();
  await signIn(ada, 'admin');
  await ada.goto(address);
  await ada.getByLabel('Notes about this client').fill('Prefers a call before noon.');
  await ada.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(ada.getByText('Saved.')).toBeVisible();

  // Mo's page was opened before Ada wrote her note.
  await shown(mo.getByLabel('Industry')).fill('Retail');
  await mo.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(mo.getByText('Saved.')).toBeVisible();
  await expect(shown(mo.getByLabel('Notes about this client'))).toHaveValue(
    'Prefers a call before noon.',
  );

  await ada.reload();
  await expect(ada.getByLabel('Industry')).toHaveValue('Retail');
  await expect(ada.getByLabel('Notes about this client')).toHaveValue(
    'Prefers a call before noon.',
  );
});

test('what you typed but have not saved survives the page getting fresh data', async ({
  browser,
  baseURL,
}) => {
  const mo = await (await browser.newContext({ baseURL })).newPage();
  await signIn(mo, 'member');
  await newClient(mo, 'Acme Trading');
  const address = mo.url();

  const ada = await (await browser.newContext({ baseURL })).newPage();
  await signIn(ada, 'admin');
  await ada.goto(address);
  await ada.getByLabel('Notes about this client').fill('Prefers a call before noon.');
  await ada.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(ada.getByText('Saved.')).toBeVisible();

  // Mo is half-way through an edit when adding a contact refreshes the page's data.
  await shown(mo.getByLabel('Industry')).fill('Retail');
  await mo.getByRole('button', { name: 'Add contact' }).click();
  await mo.getByRole('dialog').getByLabel('Name').fill('Omar Faruk');
  await mo.getByRole('dialog').getByRole('button', { name: 'Add contact' }).click();
  await expect(contactRow(mo, 'Omar Faruk')).toBeVisible();
  await expect(shown(mo.getByLabel('Industry'))).toHaveValue('Retail');

  await mo.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(mo.getByText('Saved.')).toBeVisible();
  await mo.reload();
  await expect(mo.getByLabel('Industry')).toHaveValue('Retail');
  await expect(mo.getByLabel('Notes about this client')).toHaveValue(
    'Prefers a call before noon.',
  );
});

test('changing only the owner on a client’s page is saved', async ({ page }) => {
  await signIn(page, 'admin');
  await newClient(page, 'Acme Trading');
  await shown(page.getByLabel('Owner')).selectOption({ label: PEOPLE.member.name });
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('Saved.')).toBeVisible();

  await page.reload();
  await expect(page.getByLabel('Owner').locator('option:checked')).toHaveText(PEOPLE.member.name);
});

test('a client’s page shows its projects, its tasks and what happened', async ({ page }) => {
  const acme = await seedClient('Acme Trading');
  const project = await seedProject({ name: 'Website redesign', clientId: acme });
  await seedTask({ title: 'Draft the sitemap', projectId: project });
  await seedTask({ title: 'Renewal call', clientId: acme });
  await signIn(page, 'member');
  await page.goto(`/clients/${acme}`);
  await expect(page.getByRole('link', { name: 'Open projects 1' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Open tasks 2' })).toBeVisible();

  await tab(page, 'Projects').click();
  await expect(page).toHaveURL(/tab=projects$/);
  await expect(page.getByRole('link', { name: 'Website redesign', exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'New project' })).toHaveAttribute(
    'href',
    `/projects/new?client=${acme}`,
  );

  await tab(page, 'Tasks').click();
  // Through its project.
  await expect(page.getByRole('link', { name: /Draft the sitemap/ })).toBeVisible();
  await expect(page.getByRole('link', { name: 'New task' })).toHaveAttribute(
    'href',
    `/tasks/new?client=${acme}`,
  );
  await page.getByRole('button', { name: 'Mark done: Renewal call' }).click();
  await expect(page.getByRole('button', { name: 'Reopen: Renewal call' })).toBeVisible();

  await tab(page, 'Activity').click();
  const timeline = page.getByRole('list', { name: 'Activity' });
  for (const line of [
    'completed task Renewal call',
    'added task Draft the sitemap',
    'created project Website redesign',
    'added client Acme Trading',
  ]) {
    await expect(timeline.getByText(line)).toBeVisible();
  }
  await tab(page, 'Summary').click();
  await expect(page.getByRole('link', { name: 'Open tasks 1' })).toBeVisible();
});

test('a client won from a lead links back to the lead', async ({ page }) => {
  const acme = await seedClient('Acme Trading');
  const lead = await seedLead({ contactName: 'Sara Khan', company: 'Bright Bakery', clientId: acme });
  await signIn(page, 'member');
  await page.goto(`/clients/${acme}`);
  const card = page.getByRole('region', { name: 'Leads' });
  await expect(card.getByRole('link', { name: /Bright Bakery/ })).toContainText('Won');
  await card.getByRole('link', { name: /Bright Bakery/ }).click();
  await expect(page).toHaveURL(new RegExp(`/leads/${lead}$`));
  await page.getByRole('group', { name: 'Lead facts' }).getByRole('link', { name: 'Acme Trading' }).click();
  await expect(page).toHaveURL(new RegExp(`/clients/${acme}$`));
});

test('a client no lead was won into has no Leads card', async ({ page }) => {
  const acme = await seedClient('Acme Trading');
  await signIn(page, 'member');
  await page.goto(`/clients/${acme}`);
  await expect(page.getByRole('link', { name: 'Open tasks 0' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Leads' })).toHaveCount(0);
});

test('the count links on a client’s Summary open their tabs', async ({ page }) => {
  const acme = await seedClient('Acme Trading');
  await seedProject({ name: 'Website redesign', clientId: acme });
  await signIn(page, 'member');
  await page.goto(`/clients/${acme}`);
  await page.getByRole('link', { name: 'Open projects 1' }).click();
  await expect(page).toHaveURL(/tab=projects$/);
  await expect(page.getByRole('link', { name: 'Website redesign', exact: true })).toBeVisible();
  // A tab that does not exist shows Summary.
  await page.goto(`/clients/${acme}?tab=invoices`);
  await expect(page.getByRole('link', { name: 'Open tasks 0' })).toBeVisible();
});

test('what was typed on a client’s Summary survives a look at another tab', async ({ page }) => {
  const acme = await seedClient('Acme Trading');
  await signIn(page, 'member');
  await page.goto('/clients');
  await page.getByRole('link', { name: /Acme Trading/ }).click();
  await expect(page).toHaveURL(new RegExp(`/clients/${acme}$`));
  await shown(page.getByLabel('Industry')).fill('Retail');
  await tab(page, 'Activity').click();
  await expect(page.getByRole('list', { name: 'Activity' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Save', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Add contact' })).toBeVisible();
  await tab(page, 'Summary').click();
  await expect(shown(page.getByLabel('Industry'))).toHaveValue('Retail');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('Saved.')).toBeVisible();
});

test('New project from a client’s page starts with that client chosen', async ({ page }) => {
  const acme = await seedClient('Acme Trading');
  await seedClient('Beta Labs');
  await signIn(page, 'member');
  await page.goto(`/clients/${acme}?tab=projects`);
  await page.getByRole('link', { name: 'New project' }).click();
  await expect(
    page.getByRole('combobox', { name: 'Client', exact: true }).locator('option:checked'),
  ).toHaveText('Acme Trading');
});

test('a client with a project cannot be deleted, and the page says why', async ({ page }) => {
  const acme = await seedClient('Acme Trading');
  await seedProject({ name: 'Website redesign', clientId: acme });
  await signIn(page, 'admin');
  await page.goto('/clients');
  await page.getByRole('link', { name: /Acme Trading/ }).click();
  // The confirmation says what deleting removes; its button is pressed there.
  await openAndChoose(
    page.getByRole('button', { name: 'Delete', exact: true }),
    page
      .getByRole('alertdialog')
      .filter({
        hasText:
          'The client, its contacts, the tasks linked to it, and their comments and files will be removed. This cannot be undone.',
      })
      .getByRole('button', { name: 'Delete client' }),
  );
  await expect(
    shown(
      page.getByText(
        'This client has projects, so it cannot be deleted. Set it to Inactive instead.',
      ),
    ),
  ).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Acme Trading' })).toBeVisible();
  await page.getByRole('button', { name: 'Set inactive' }).click();
  await expect(page.getByRole('button', { name: 'Set active' })).toBeVisible();
});

test('an inactive client offers no New project', async ({ page }) => {
  const dormant = await seedClient('Dormant Co', { status: 'inactive' });
  await signIn(page, 'member');
  await page.goto(`/clients/${dormant}?tab=projects`);
  await expect(page.getByText('Set this client to Active to add a project.')).toBeVisible();
  await expect(page.getByRole('link', { name: 'New project' })).toHaveCount(0);
});

test('on a phone the list and the detail are separate screens', async ({ page }, info) => {
  test.skip(info.project.name !== 'phone');
  await signIn(page, 'member');
  await newClient(page, 'Acme Trading');
  await expect(page.getByRole('searchbox', { name: 'Search clients' })).toBeHidden();
  await page.getByRole('link', { name: 'Clients', exact: true }).click();
  await expect(page.getByRole('searchbox', { name: 'Search clients' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Acme Trading' })).toBeHidden();
});

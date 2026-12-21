import { expect, test, type Page } from '@playwright/test';
import { addDays, formatDate } from '@/lib/dates';
import { e2eToday, reseed, shown, signIn } from './helpers';

test.beforeEach(reseed);

const TASK_ADDRESS = /\/tasks\/[0-9a-f-]{36}$/;

const facts = (page: Page) => page.getByRole('group', { name: 'Task facts' });
const box = (page: Page, name: string) => page.getByRole('textbox', { name, exact: true });
const pick = (page: Page, name: string) => page.getByRole('combobox', { name, exact: true });
const row = (page: Page, title: string) => page.getByRole('link', { name: new RegExp(title) });

test('a weekly task ticked done comes back a week later', async ({ page }) => {
  const today = e2eToday();
  await signIn(page, 'member');
  await page.goto('/tasks/new');
  await box(page, 'Title').fill('Send the weekly report');
  await shown(page.getByLabel('Due date')).fill(today);
  // Every means nothing until Repeat says days, weeks or months.
  await expect(box(page, 'Every')).toBeDisabled();
  await pick(page, 'Repeat').selectOption('Weeks');
  await expect(box(page, 'Every')).toBeEnabled();
  await page.getByRole('button', { name: 'Create task' }).click();
  await expect(page).toHaveURL(TASK_ADDRESS);
  await expect(facts(page).getByText('Repeats every week')).toBeVisible();

  await page.getByRole('button', { name: 'Mark done', exact: true }).click();
  await expect(facts(page).getByText('Done', { exact: true })).toBeVisible();
  await expect(page.getByText('its next one has been added to the list')).toBeVisible();

  // The open list has only the next one, due a week later.
  await page.goto('/tasks');
  await expect(row(page, 'Send the weekly report')).toHaveCount(1);
  await expect(row(page, 'Send the weekly report')).toContainText(formatDate(addDays(today, 7)));
  await row(page, 'Send the weekly report').click();
  await expect(page).toHaveURL(TASK_ADDRESS);
  await expect(facts(page).getByText('To do', { exact: true })).toBeVisible();
  await expect(facts(page).getByText('Repeats every week')).toBeVisible();
  await expect(pick(page, 'Repeat').locator('option:checked')).toHaveText('Weeks');
});

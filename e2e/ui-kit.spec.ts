import { expect, test } from '@playwright/test';

const COMPONENTS = [
  'Panel',
  'Card',
  'PillButton',
  'IconButton',
  'Avatar',
  'Badge',
  'Tabs',
  'ListCard',
  'Fields',
  'Menu',
  'Dialog',
  'ConfirmDialog',
  'EmptyState',
  'ListDetail',
  'StageBar',
];

test('the showcase renders every shared component', async ({ page }, testInfo) => {
  const errors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });

  await page.goto('/ui-kit');
  for (const name of COMPONENTS) {
    await expect(page.getByRole('heading', { name, exact: true })).toBeVisible();
  }
  // The Rapid Tech look's own pieces: the pale-blue button and the badge tones.
  await expect(page.getByRole('button', { name: 'Soft', exact: true })).toBeVisible();
  for (const tone of ['Brand', 'Good', 'Attention']) {
    await expect(page.getByText(tone, { exact: true })).toBeVisible();
  }

  await page.screenshot({
    path: `test-results/ui-kit-${testInfo.project.name}.png`,
    fullPage: true,
  });
  expect(errors).toEqual([]);
});

test('ListDetail shows list and detail side by side, or one at a time on a phone', async ({
  page,
}, testInfo) => {
  await page.goto('/ui-kit');
  const phone = testInfo.project.name === 'phone';

  // Nothing chosen: a phone shows the list alone.
  const idle = page.getByTestId('list-detail-idle');
  await expect(idle.getByText('Sample list')).toBeVisible();
  await expect(idle.getByText('Choose a sample')).toBeVisible({ visible: !phone });
  await expect(idle.getByRole('link', { name: 'All samples' })).toBeHidden();

  // A record chosen: a phone shows the detail alone, under the back link.
  const chosen = page.getByTestId('list-detail-chosen');
  await expect(chosen.getByText('Sample detail')).toBeVisible();
  await expect(chosen.getByText('Sample list')).toBeVisible({ visible: !phone });
  await expect(chosen.getByRole('link', { name: 'All samples' })).toBeVisible({ visible: phone });
});

test('the star on a required field is not read out as part of its name', async ({ page }) => {
  await page.goto('/ui-kit');
  const field = page.getByRole('textbox', { name: 'Name', exact: true });
  await expect(field).toHaveValue('Northwind Traders');
  await expect(field).toHaveAttribute('required', '');
});

test('the chart pieces show their figures without a pointer', async ({ page }) => {
  await page.goto('/ui-kit');

  // Two kinds of column: a legend names them both.
  const money = page.getByRole('figure', { name: /Invoiced and received/ });
  await expect(money.getByRole('listitem')).toHaveText(['Invoiced', 'Received']);
  // Hovering a column names it; nothing else depends on a pointer.
  await expect(money.getByTitle('Dec · Received 1,900.00')).toBeVisible();
  // The same figures are in a table, for whoever cannot hover or cannot see.
  const table = money.getByRole('table', { name: 'Invoiced and received' });
  await expect(table).toBeHidden();
  await money.getByText('Show the figures').click();
  const december = table.getByRole('row', { name: /Dec/ });
  await expect(december.getByRole('cell')).toHaveText(['1,500.00', '1,900.00']);
  await expect(table.getByRole('columnheader')).toHaveText(['Invoiced', 'Received']);

  // One kind of column needs no legend: its title says what it is.
  const weeks = page.getByRole('figure', { name: /Tasks finished/ });
  await expect(weeks.getByRole('list')).toHaveCount(0);

  const none = page.getByRole('figure', { name: /A chart with nothing in it/ });
  await expect(none).toContainText('Nothing in this period yet.');
  await expect(none.getByText('Show the figures')).toHaveCount(0);

  const kinds = page.getByRole('listitem').filter({ hasText: 'Websites & software' });
  await expect(kinds).toContainText('4');

  // The chip shows the size of the change, and says it in full to a screen reader.
  const received = page
    .locator('div')
    .filter({ has: page.getByText('Received this month', { exact: true }) })
    .last();
  await expect(received.getByText('8%', { exact: true })).toBeVisible();
  await expect(received).toContainText('8% less than the same days of last month');
  await expect(
    page.getByRole('link', {
      name: /Tasks finished this month 12\s+12% more than the same days of last month/,
    }),
  ).toBeVisible();
  const invoiced = page
    .locator('div')
    .filter({ has: page.getByText('Invoiced this month', { exact: true }) })
    .last();
  await expect(invoiced.getByText('Same', { exact: true })).toBeVisible();
  await expect(invoiced).toContainText('the same as the same days of last month');
});

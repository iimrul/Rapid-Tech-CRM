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

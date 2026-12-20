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

  await page.screenshot({
    path: `test-results/ui-kit-${testInfo.project.name}.png`,
    fullPage: true,
  });
  expect(errors).toEqual([]);
});

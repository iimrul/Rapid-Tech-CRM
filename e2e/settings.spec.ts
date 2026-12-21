import { expect, test, type Page } from '@playwright/test';
import { e2eToday, openMenuIfPhone, reseed, signIn } from './helpers';

test.beforeEach(reseed);

const box = (page: Page, name: string) => page.getByRole('textbox', { name, exact: true });
const zone = (page: Page) => page.getByRole('combobox', { name: 'Business time zone' });
const save = (page: Page) => page.getByRole('button', { name: 'Save', exact: true });
const nextNumber = (page: Page) => page.getByText('Next number:');
const year = () => e2eToday().slice(0, 4);

test('an admin keeps the business details, currency and numbering', async ({ page }, info) => {
  await signIn(page, 'admin');
  await openMenuIfPhone(page, info.project.name);
  await page.getByRole('link', { name: 'Settings', exact: true }).click();
  await expect(page).toHaveURL(/\/settings$/);
  await expect(page.getByRole('heading', { name: 'Settings', level: 1 })).toBeVisible();
  await expect(box(page, 'Business name')).toHaveValue('Rapid Tech');
  await expect(zone(page).locator('option:checked')).toHaveText('Default: UTC');
  await expect(nextNumber(page)).toHaveText(`Next number: ${year()}-0001`);
  // Kept for comparing the page with the design by eye.
  await page.screenshot({ path: `test-results/settings-${info.project.name}.png`, fullPage: true });

  await box(page, 'Business name').fill('Rapid Tech Ltd');
  await box(page, 'Address').fill('House 12, Road 4, Dhanmondi, Dhaka');
  await box(page, 'Currency code').fill('bdt');
  await box(page, 'Currency symbol').fill('৳');
  await box(page, 'Default tax %').fill('7.5');
  await box(page, 'Invoice number prefix').fill('RT-');
  await box(page, 'Next invoice number').fill('120');
  await expect(nextNumber(page)).toHaveText(`Next number: RT-${year()}-0120`);
  await box(page, 'Payment instructions').fill('Bank transfer to account 0123456789.');
  await zone(page).selectOption('Asia/Dhaka');
  await save(page).click();
  await expect(page.getByText('Saved.')).toBeVisible();

  await page.reload();
  await expect(box(page, 'Business name')).toHaveValue('Rapid Tech Ltd');
  await expect(box(page, 'Currency code')).toHaveValue('BDT');
  await expect(box(page, 'Currency symbol')).toHaveValue('৳');
  await expect(box(page, 'Default tax %')).toHaveValue('7.5');
  await expect(box(page, 'Invoice number prefix')).toHaveValue('RT-');
  await expect(box(page, 'Next invoice number')).toHaveValue('120');
  await expect(zone(page)).toHaveValue('Asia/Dhaka');
});

test('a refused value is explained under its field and nothing is saved', async ({ page }) => {
  await signIn(page, 'admin');
  await page.goto('/settings');
  await box(page, 'Next invoice number').fill('0');
  await expect(nextNumber(page)).toHaveCount(0);
  await box(page, 'Currency code').fill('US');
  await save(page).click();
  await expect(page.getByText('Enter a whole number of 1 or more.')).toBeVisible();
  await expect(page.getByText('Enter a 3-letter currency code, like USD.')).toBeVisible();
  await page.reload();
  await expect(box(page, 'Next invoice number')).toHaveValue('1');
  await expect(box(page, 'Currency code')).toHaveValue('');
});

test('a logo is shown once uploaded and can be removed', async ({ page }) => {
  await signIn(page, 'admin');
  await page.goto('/settings');
  const logo = page.getByRole('region', { name: 'Logo' });
  await expect(logo.getByText('No logo yet.')).toBeVisible();
  await logo.getByLabel('Logo file').setInputFiles('src/components/brand/rapid-tech-mark.png');
  await logo.getByRole('button', { name: 'Upload logo' }).click();
  const picture = logo.getByRole('img', { name: 'Business logo' });
  await expect(picture).toBeVisible();
  // The picture really arrived, from the server.
  await expect
    .poll(() => picture.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth))
    .toBeGreaterThan(0);

  await logo.getByRole('button', { name: 'Remove logo' }).click();
  await expect(logo.getByText('No logo yet.')).toBeVisible();
});

test('a file that is not a PNG or JPEG is refused as a logo', async ({ page }) => {
  await signIn(page, 'admin');
  await page.goto('/settings');
  const logo = page.getByRole('region', { name: 'Logo' });
  await logo.getByLabel('Logo file').setInputFiles({
    name: 'logo.png',
    mimeType: 'image/png',
    buffer: Buffer.from('GIF89a not really a png'),
  });
  await logo.getByRole('button', { name: 'Upload logo' }).click();
  await expect(logo.getByText('Choose a PNG or JPEG image of 500 KB or less.')).toBeVisible();
  await expect(logo.getByText('No logo yet.')).toBeVisible();
});

test('a logo over 500 KB is refused for its size, even one too big to send', async ({ page }) => {
  await signIn(page, 'admin');
  await page.goto('/settings');
  const logo = page.getByRole('region', { name: 'Logo' });
  // A PNG's first bytes and 1.5 MB more: more than the CRM takes in one go.
  const start = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  await logo.getByLabel('Logo file').setInputFiles({
    name: 'big.png',
    mimeType: 'image/png',
    buffer: Buffer.concat([start, Buffer.alloc(1_572_864)]),
  });
  await logo.getByRole('button', { name: 'Upload logo' }).click();
  await expect(logo.getByText('Choose a PNG or JPEG image of 500 KB or less.')).toBeVisible();
  await expect(logo.getByText('No logo yet.')).toBeVisible();
});

test('a member has no Settings and gets not-found at its addresses', async ({ page }) => {
  await signIn(page, 'member');
  await expect(page.getByRole('link', { name: 'Settings', exact: true })).toHaveCount(0);
  await page.goto('/settings');
  await expect(page.getByText("This page doesn't exist")).toBeVisible();
  expect((await page.request.get('/settings/logo')).status()).toBe(404);
});

import { readFile, writeFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { addFile } from '@/server/files/service';
import { reseed, seedTask, shown, signIn, viewerOf } from './helpers';

test.beforeEach(reseed);

const files = (page: Page) => shown(page.getByRole('region', { name: 'Files' }));

/** Not English, with brackets: the header must carry it unchanged. */
const NAME = 'রিপোর্ট (v2).pdf';

test('a file attached to a task downloads as it was and can be removed', async ({ page }) => {
  const task = await seedTask({ title: 'Draft the sitemap', assignee: 'member' });
  await signIn(page, 'member');
  await page.goto(`/tasks/${task}`);
  await expect(files(page).getByText('No files yet.')).toBeVisible();

  const bytes = Buffer.from([0x25, 0x50, 0x44, 0x46, 0x2d, 0x00, 0xff, 0x0d, 0x0a, 0x7f]);
  await files(page).getByLabel('Add a file (up to 25 MB)').setInputFiles({
    name: NAME,
    mimeType: 'application/pdf',
    buffer: bytes,
  });
  await files(page).getByRole('button', { name: 'Upload' }).click();
  const link = files(page).getByRole('link', { name: NAME });
  await expect(link).toBeVisible();
  await expect(files(page).getByText('10 bytes', { exact: false })).toBeVisible();

  const download = page.waitForEvent('download');
  await link.click();
  const file = await download;
  expect(file.suggestedFilename()).toBe(NAME);
  expect(await readFile(await file.path())).toEqual(bytes);

  await files(page).getByRole('button', { name: `Remove ${NAME}` }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Remove file' }).click();
  await expect(files(page).getByText('No files yet.')).toBeVisible();
});

test('a file over 25 MB is refused with a message', async ({ page }, info) => {
  const task = await seedTask({ title: 'Draft the sitemap', assignee: 'member' });
  const big = info.outputPath('big.bin');
  await writeFile(big, Buffer.alloc(26_214_401));
  await signIn(page, 'member');
  await page.goto(`/tasks/${task}`);
  await files(page).getByLabel('Add a file (up to 25 MB)').setInputFiles(big);
  await files(page).getByRole('button', { name: 'Upload' }).click();
  await expect(files(page).getByRole('alert')).toHaveText('A file can be at most 25 MB.');
  await expect(files(page).getByText('No files yet.')).toBeVisible();
});

test('a file asked for while signed out leads to signing in', async ({ page }) => {
  const task = await seedTask({ title: 'Draft the sitemap', assignee: 'member' });
  const { id } = await addFile(
    await viewerOf('member'),
    { kind: 'task', id: task },
    { name: 'brief.pdf', type: 'application/pdf', bytes: new TextEncoder().encode('%PDF- x') },
  );
  const answer = await page.request.get(`/files/${id}`);
  expect(answer.url()).toMatch(/\/sign-in/);
  expect(answer.headers()['content-disposition']).toBeUndefined();
});

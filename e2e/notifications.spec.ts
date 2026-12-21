import { expect, test } from '@playwright/test';
import { e2eToday, reseed, seedTask, signIn } from './helpers';

test.beforeEach(reseed);

test("a task given by the admin shows on the member's bell and opens from there", async ({
  page,
}) => {
  const id = await seedTask({ title: 'Draft the sitemap', assignee: 'member' }, 'admin');
  await seedTask({ title: 'Note to self', assignee: 'member' }, 'member');
  await signIn(page, 'member');
  await page.goto('/home');

  await page.getByRole('link', { name: 'Notifications, 1 unread' }).click();
  await expect(page).toHaveURL(/\/notifications$/);
  await expect(page.getByRole('heading', { name: 'Notifications' })).toBeVisible();
  await page.getByRole('button', { name: /gave you a task: Draft the sitemap/ }).click();

  await expect(page).toHaveURL(new RegExp(`/tasks/${id}$`));
  await expect(page.getByRole('heading', { name: 'Draft the sitemap' })).toBeVisible();
  // Opened, it is read: the bell has nothing new.
  await expect(page.getByRole('link', { name: 'Notifications', exact: true })).toBeVisible();
});

test('mark all as read empties the bell', async ({ page }) => {
  await seedTask({ title: 'Draft the sitemap', assignee: 'member' }, 'admin');
  await seedTask({ title: 'Call the client back', assignee: 'member' }, 'admin');
  await signIn(page, 'member');
  await page.goto('/notifications');

  await expect(page.getByRole('link', { name: 'Notifications, 2 unread' })).toBeVisible();
  await page.getByRole('button', { name: 'Mark all as read' }).click();
  await expect(page.getByRole('link', { name: 'Notifications', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Mark all as read' })).toBeDisabled();
});

test('the daily job puts due-date reminders on the bell, and needs its secret', async ({
  page,
  request,
}) => {
  await seedTask({ title: 'Pay the hosting bill', assignee: 'member', dueDate: e2eToday() });
  // No session is needed, but without the secret the address is not found.
  expect((await request.post('/jobs/daily', { maxRedirects: 0 })).status()).toBe(404);

  const ran = await request.post('/jobs/daily', {
    headers: { authorization: `Bearer ${process.env.CRON_SECRET}` },
  });
  expect(ran.status()).toBe(200);
  expect(await ran.json()).toMatchObject({ day: e2eToday() });

  await signIn(page, 'member');
  await page.goto('/notifications');
  await expect(page.getByRole('button', { name: /Due today: Pay the hosting bill/ })).toBeVisible();
});

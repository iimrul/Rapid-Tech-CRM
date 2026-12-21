import { expect, test } from '@playwright/test';
import { reseed, seedTask, signIn } from './helpers';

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

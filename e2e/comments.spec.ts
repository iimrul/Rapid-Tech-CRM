import { expect, test } from '@playwright/test';
import { addComment } from '@/server/comments/service';
import { reseed, seedClient, seedProject, seedTask, shown, signIn, viewerOf } from './helpers';

test.beforeEach(reseed);

test('a comment on a task is added, edited and deleted', async ({ page }) => {
  const task = await seedTask({ title: 'Draft the sitemap' });
  await signIn(page, 'member');
  await page.goto(`/tasks/${task}`);
  const thread = shown(page.getByRole('region', { name: 'Comments' }));
  await expect(thread.getByText('No comments yet.')).toBeVisible();

  // Nothing written: refused under the box.
  await thread.getByRole('button', { name: 'Add comment' }).click();
  await expect(thread.getByText('Write a comment.')).toBeVisible();

  await thread.getByLabel('Add a comment').fill('Started on it.\nHome page first.');
  await thread.getByRole('button', { name: 'Add comment' }).click();
  const comment = thread.getByRole('listitem').filter({ hasText: 'Started on it.' });
  await expect(comment).toContainText('Home page first.');
  await expect(thread.getByLabel('Add a comment')).toHaveValue('');

  await comment.getByRole('button', { name: 'Edit' }).click();
  await comment.getByLabel('Comment').fill('Started on it. Home page done.');
  await comment.getByRole('button', { name: 'Save comment' }).click();
  const edited = thread.getByRole('listitem').filter({ hasText: 'Home page done.' });
  await expect(edited).toContainText('edited');

  await edited.getByRole('button', { name: 'Delete' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Delete comment' }).click();
  await expect(thread.getByText('No comments yet.')).toBeVisible();
});

test("a project's Comments tab keeps the thread", async ({ page }) => {
  const project = await seedProject(
    { name: 'Website', clientId: await seedClient('Acme Trading') },
    'admin',
  );
  await addComment(
    await viewerOf('admin'),
    { kind: 'project', id: project },
    { body: 'Kick-off on Monday' },
  );

  await signIn(page, 'member');
  await page.goto(`/projects/${project}?tab=comments`);
  const thread = shown(page.getByRole('region', { name: 'Comments' }));
  const theirs = thread.getByRole('listitem').filter({ hasText: 'Kick-off on Monday' });
  await expect(theirs).toBeVisible();
  // Someone else's comment: no Edit, and Delete is for its author or an admin.
  await expect(theirs.getByRole('button')).toHaveCount(0);

  await thread.getByLabel('Add a comment').fill('I will be there');
  await thread.getByRole('button', { name: 'Add comment' }).click();
  const mine = thread.getByRole('listitem').filter({ hasText: 'I will be there' });
  await expect(mine.getByRole('button', { name: 'Edit' })).toBeVisible();
  await expect(mine.getByRole('button', { name: 'Delete' })).toBeVisible();

  await page.goto(`/projects/${project}?tab=activity`);
  await expect(shown(page.getByRole('list', { name: 'Activity' }))).toContainText(
    'commented on Website',
  );
});

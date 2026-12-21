import { expect, test } from '@playwright/test';
import { addDays } from '@/lib/dates';
import { completeTask } from '@/server/tasks/service';
import { e2eToday, reseed, seedTask, shown, signIn, viewerOf } from './helpers';

test.beforeEach(reseed);

test('My Work shows only my tasks, grouped, and the switch shows completed ones', async ({
  page,
}, info) => {
  const today = e2eToday();
  await seedTask({ title: 'Mine today', dueDate: today });
  await seedTask({ title: 'Mine, late', dueDate: addDays(today, -3) });
  await seedTask({ title: 'Ada’s job', dueDate: today, assignee: 'admin' });
  await completeTask(await viewerOf('member'), await seedTask({ title: 'Mine, finished' }));
  await signIn(page, 'member');
  await page.goto('/my-work');
  await expect(
    page.getByRole('region', { name: 'Overdue' }).getByRole('link', { name: /Mine, late/ }),
  ).toBeVisible();
  await expect(
    page
      .getByRole('region', { name: 'Today', exact: true })
      .getByRole('link', { name: /Mine today/ }),
  ).toBeVisible();
  await expect(page.getByRole('link', { name: /Ada’s job/ })).toHaveCount(0);
  await expect(page.getByRole('link', { name: /Mine, finished/ })).toHaveCount(0);
  // Kept for comparing the page with the design by eye.
  await page.screenshot({ path: `test-results/my-work-${info.project.name}.png`, fullPage: true });

  const showCompleted = page.getByRole('switch', { name: 'Show completed' });
  await expect(showCompleted).toHaveAttribute('aria-checked', 'false');
  await showCompleted.click();
  await expect(page).toHaveURL(/\/my-work\?done=1$/);
  await expect(page.getByRole('switch', { name: 'Show completed' })).toHaveAttribute(
    'aria-checked',
    'true',
  );
  await expect(
    page.getByRole('region', { name: 'Completed' }).getByRole('link', { name: /Mine, finished/ }),
  ).toBeVisible();
});

test('choosing a task in My Work opens it there; on a phone the list gives way to it', async ({
  page,
}, info) => {
  await seedTask({ title: 'Mine today', dueDate: e2eToday() });
  await signIn(page, 'member');
  await page.goto('/my-work');
  await page.getByRole('link', { name: /Mine today/ }).click();
  await expect(page).toHaveURL(/\/my-work\/[0-9a-f-]{36}$/);
  await expect(page.getByRole('heading', { name: 'Mine today' })).toBeVisible();
  if (info.project.name === 'phone') {
    await expect(page.getByRole('switch', { name: 'Show completed' })).toBeHidden();
    await page.getByRole('link', { name: 'My Work', exact: true }).click();
    await expect(page.getByRole('switch', { name: 'Show completed' })).toBeVisible();
  } else {
    await expect(page.getByRole('link', { name: /Mine today/ })).toHaveAttribute(
      'aria-current',
      'true',
    );
  }
});

test('a task finished in My Work leaves the list', async ({ page }) => {
  await seedTask({ title: 'Mine today', dueDate: e2eToday() });
  await signIn(page, 'member');
  await page.goto('/my-work');
  await page.getByRole('button', { name: 'Mark done: Mine today' }).click();
  await expect(page.getByRole('link', { name: /Mine today/ })).toHaveCount(0);
  await expect(
    shown(page.getByText('Nothing on your plate. Tasks assigned to you show up here.')),
  ).toBeVisible();
});

test('a task deleted from My Work goes back to My Work', async ({ page }) => {
  await seedTask({ title: 'Mine today', dueDate: e2eToday() });
  await signIn(page, 'member');
  await page.goto('/my-work');
  await page.getByRole('link', { name: /Mine today/ }).click();
  await expect(page).toHaveURL(/\/my-work\/[0-9a-f-]{36}$/);
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await page.getByRole('button', { name: 'Delete task' }).click();
  await expect(page).toHaveURL(/\/my-work$/);
  await expect(page.getByRole('link', { name: /Mine today/ })).toHaveCount(0);
});

test('the menu has My Work and Tasks, and + New offers a task', async ({ page }, info) => {
  await signIn(page, 'member');
  if (info.project.name === 'phone') await page.getByRole('button', { name: 'Open menu' }).click();
  for (const name of ['My Work', 'Projects', 'Tasks']) {
    await expect(page.getByRole('link', { name, exact: true })).toBeVisible();
  }
  if (info.project.name === 'phone') await page.getByRole('button', { name: 'Close menu' }).click();
  await page.getByRole('button', { name: 'New', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Task' }).click();
  await expect(page).toHaveURL(/\/tasks\/new$/);
});

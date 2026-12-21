import { beforeEach, expect, it } from 'vitest';
import { db } from '@/db';
import { notifications } from '@/db/schema';
import { addDays, todayIn } from '@/lib/dates';
import type { Viewer } from '@/server/auth/viewer';
import { runDailyJob } from '@/server/jobs/daily';
import { listNotifications } from '@/server/notifications/service';
import { deactivatePerson } from '@/server/people/service';
import { completeTask, createTask, updateTask } from '@/server/tasks/service';
import { resetDb, twoConnectionsOpen } from '../helpers/db';
import { asViewer } from '../helpers/people';

let admin: Viewer;
let member: Viewer;
let today: string;

beforeEach(async () => {
  await resetDb();
  admin = await asViewer('admin', 'boss@example.test');
  member = await asViewer('member', 'staff@example.test');
  // The tests' business time zone is UTC (.env.test).
  today = todayIn('UTC', new Date());
});

/** A task the member gave themself, so nobody was told it was given. */
async function due(title: string, dueDate?: string, who: Viewer = member): Promise<string> {
  return (await createTask(who, { title, assigneeId: who.id, dueDate })).id;
}

/** Noon on that day in the business time zone: when the job runs "on" it. */
const on = (day: string) => ({ now: new Date(`${day}T12:00:00Z`) });

const reminders = async (viewer: Viewer) =>
  (await listNotifications(viewer))
    .map((notification) => `${notification.kind}: ${notification.taskTitle}`)
    .sort();

it('reminds the assignee of tasks due tomorrow, due today and overdue', async () => {
  await due('Tomorrow', addDays(today, 1));
  await due('Today', today);
  await due('Last week', addDays(today, -7));
  await due('Next week', addDays(today, 7));

  expect(await runDailyJob()).toEqual({ day: today, reminders: 3, emails: 0, failed: 0 });
  expect(await reminders(member)).toEqual([
    'task_due_today: Today',
    'task_due_tomorrow: Tomorrow',
    'task_overdue: Last week',
  ]);
  // Nobody did it: a reminder names no one.
  const names = (await listNotifications(member)).map((notification) => notification.actorName);
  expect(names).toEqual([null, null, null]);
});

it('running it twice on one day adds nothing', async () => {
  await due('Tomorrow', addDays(today, 1));
  await due('Today', today);

  await twoConnectionsOpen();
  const [one, two] = await Promise.all([runDailyJob(), runDailyJob()]);
  expect(one.reminders + two.reminders).toBe(2);
  expect((await runDailyJob()).reminders).toBe(0);
  expect(await reminders(member)).toEqual([
    'task_due_today: Today',
    'task_due_tomorrow: Tomorrow',
  ]);
});

it('an overdue task is reminded once, and a new due date gets its own reminders', async () => {
  const late = await due('Send the invoice', addDays(today, -2));
  await runDailyJob(on(today));
  await runDailyJob(on(addDays(today, 1)));
  await runDailyJob(on(addDays(today, 2)));
  expect(await reminders(member)).toEqual(['task_overdue: Send the invoice']);

  // Given until tomorrow, it is due tomorrow, then due today, then late again.
  await updateTask(member, late, { dueDate: addDays(today, 1) });
  await runDailyJob(on(today));
  await runDailyJob(on(addDays(today, 1)));
  await runDailyJob(on(addDays(today, 2)));
  await runDailyJob(on(addDays(today, 3)));
  expect(await reminders(member)).toEqual([
    'task_due_today: Send the invoice',
    'task_due_tomorrow: Send the invoice',
    'task_overdue: Send the invoice',
    'task_overdue: Send the invoice',
  ]);
});

it("a done task, a task with no due date and an inactive person's task get none", async () => {
  await completeTask(member, await due('Already done', today));
  await due('Whenever');
  const leaver = await asViewer('member', 'leaver@example.test');
  await due('Left behind', today, leaver);
  await deactivatePerson(admin, leaver.id);

  expect((await runDailyJob()).reminders).toBe(0);
  expect(await db.select().from(notifications)).toEqual([]);
});

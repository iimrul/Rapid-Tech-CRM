import { beforeEach, expect, it } from 'vitest';
import { db } from '@/db';
import { morningEmails } from '@/db/schema';
import { env } from '@/env';
import { addDays, formatDate, todayIn } from '@/lib/dates';
import type { Viewer } from '@/server/auth/viewer';
import { runDailyJob } from '@/server/jobs/daily';
import type { MailMessage, MailSender } from '@/server/mail/message';
import { setMorningEmail } from '@/server/people/preferences';
import { deactivatePerson } from '@/server/people/service';
import { completeTask, createTask } from '@/server/tasks/service';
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

/** A pretend mail server that keeps what it is given, or is down. */
function mailServer({ down = false } = {}) {
  const sent: MailMessage[] = [];
  const send: MailSender = async (message) => {
    if (down) throw new Error('The mail server is down.');
    sent.push(message);
  };
  return { sent, send };
}

/** A task someone gave themself. */
async function due(who: Viewer, title: string, dueDate?: string): Promise<string> {
  return (await createTask(who, { title, assigneeId: who.id, dueDate })).id;
}

const on = (day: string) => new Date(`${day}T12:00:00Z`);

it('each person who switched it on gets one email listing their tasks due today and overdue', async () => {
  await setMorningEmail(member, true);
  await setMorningEmail(admin, true);
  await due(member, 'Draft the sitemap', today);
  await due(member, 'Call the printer', addDays(today, -3));
  await due(member, 'Not yet', addDays(today, 1));
  await completeTask(member, await due(member, 'Done already', today));
  await due(admin, 'Approve the budget', today);
  const other = await asViewer('member', 'other@example.test');
  await due(other, 'Switched off', today);

  const { sent, send } = mailServer();
  expect(await runDailyJob({ send })).toMatchObject({ day: today, emails: 2, failed: 0 });
  expect(sent.map((message) => message.to).sort()).toEqual([
    'boss@example.test',
    'staff@example.test',
  ]);
  const mine = sent.find((message) => message.to === 'staff@example.test')!;
  expect(mine.subject).toBe(`Your tasks for ${formatDate(today)}`);
  expect(mine.text).toContain('Due today (1)');
  expect(mine.text).toContain('Draft the sitemap');
  expect(mine.text).toContain('Overdue (1)');
  expect(mine.text).toContain('Call the printer');
  expect(mine.text).toContain(`${env.BETTER_AUTH_URL.replace(/\/+$/, '')}/tasks/`);
  expect(mine.text).not.toContain('Not yet');
  expect(mine.text).not.toContain('Done already');
  expect(mine.html).toContain('Draft the sitemap</a>');
});

it('nobody gets a second email on the same day, and a failed send is tried again on the next run', async () => {
  await setMorningEmail(member, true);
  await due(member, 'Draft the sitemap', today);

  const down = mailServer({ down: true });
  expect(await runDailyJob({ send: down.send })).toMatchObject({ emails: 0, failed: 1 });

  const up = mailServer();
  await twoConnectionsOpen();
  const [one, two] = await Promise.all([
    runDailyJob({ send: up.send }),
    runDailyJob({ send: up.send }),
  ]);
  expect(one.emails + two.emails).toBe(1);
  expect(await runDailyJob({ send: up.send })).toMatchObject({ emails: 0, failed: 0 });
  expect(up.sent).toHaveLength(1);

  // The next day is a new day: the task is overdue by then.
  const tomorrow = await runDailyJob({ send: up.send, now: on(addDays(today, 1)) });
  expect(tomorrow).toMatchObject({ emails: 1, failed: 0 });
  expect(up.sent[1].text).toContain('Overdue (1)');
});

it('no email when nothing is due, when it is switched off, or when email is not set up', async () => {
  await setMorningEmail(member, true);
  await due(member, 'Next week', addDays(today, 7));
  await due(admin, 'Switched off', today);
  const leaver = await asViewer('member', 'leaver@example.test');
  await setMorningEmail(leaver, true);
  await due(leaver, 'Left behind', today);
  await deactivatePerson(admin, leaver.id);

  const { sent, send } = mailServer();
  expect(await runDailyJob({ send })).toMatchObject({ emails: 0, failed: 0 });

  // Email is not set up in the tests (no SMTP), so with no sender nothing is
  // sent, nor counted as sent for the day.
  await due(member, 'Due today', today);
  expect(await runDailyJob()).toMatchObject({ emails: 0, failed: 0 });
  expect(await db.select().from(morningEmails)).toEqual([]);
  expect(sent).toEqual([]);
});

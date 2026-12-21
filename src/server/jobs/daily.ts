import { and, asc, eq, isNotNull, lte, ne } from 'drizzle-orm';
import { db } from '@/db';
import { morningEmails, tasks, user } from '@/db/schema';
import { env } from '@/env';
import { addDays } from '@/lib/dates';
import type { NotificationKind } from '@/lib/notification-text';
import { mailConfigured, smtpSender } from '@/server/mail/mailer';
import type { MailSender } from '@/server/mail/message';
import { notifyMany, type Notice } from '@/server/notifications/notify';
import { businessToday } from '@/server/today';
import { morningEmailFor, type DueTask } from './morning-email';

// The daily job: reminders on the bell for open tasks due tomorrow, due today
// and overdue, for active people. Each reminder has a key made of the task
// and its due date, so running the job again on the same day (or at the same
// moment) tells nobody twice, an overdue task is reminded once, and a new due
// date gets reminders of its own.
//
// Then, when email is set up, the morning email: to each active person who
// switched it on and has open tasks due today or overdue, once a day.

export type DailyJobResult = {
  /** The business day it ran for. */
  day: string;
  /** Reminders added to bells (not counting ones given before). */
  reminders: number;
  emails: number;
  failed: number;
};

export type DailyJobOptions = {
  /** Sends the morning emails; left out, SMTP when it is set up. */
  send?: MailSender;
  /** When it runs; left out, now. "Today" is that moment's day in the business time zone. */
  now?: Date;
};

const REMINDERS: Record<'tomorrow' | 'today' | 'overdue', [NotificationKind, string]> = {
  tomorrow: ['task_due_tomorrow', 'due_tomorrow'],
  today: ['task_due_today', 'due_today'],
  overdue: ['task_overdue', 'overdue'],
};

export async function runDailyJob(options: DailyJobOptions = {}): Promise<DailyJobResult> {
  const today = await businessToday(options.now);
  const tomorrow = addDays(today, 1);

  const due = await db
    .select({ id: tasks.id, assigneeId: tasks.assigneeId, dueDate: tasks.dueDate })
    .from(tasks)
    .innerJoin(user, eq(user.id, tasks.assigneeId))
    .where(
      and(
        ne(tasks.status, 'done'),
        isNotNull(tasks.dueDate),
        lte(tasks.dueDate, tomorrow),
        eq(user.active, true),
      ),
    );

  const notices: Notice[] = due.flatMap(({ id, assigneeId, dueDate }) => {
    if (dueDate === null) return [];
    const when = dueDate === tomorrow ? 'tomorrow' : dueDate === today ? 'today' : 'overdue';
    const [kind, key] = REMINDERS[when];
    return [{ userId: assigneeId, kind, taskId: id, dedupeKey: `${key}:${id}:${dueDate}` }];
  });
  const reminders = await db.transaction((tx) => notifyMany(tx, notices));

  const send = options.send ?? (mailConfigured() ? smtpSender() : null);
  const { emails, failed } = send ? await sendMorningEmails(send, today) : NONE_SENT;
  return { day: today, reminders, emails, failed };
}

const NONE_SENT = { emails: 0, failed: 0 };

/**
 * Each email is claimed for its person and day before it is sent, so a
 * second run (or one at the same moment) finds the claim and sends nothing.
 * A send that fails gives the claim back, so the next run tries again.
 */
async function sendMorningEmails(send: MailSender, today: string) {
  const due = await db
    .select({
      userId: user.id,
      name: user.name,
      email: user.email,
      id: tasks.id,
      title: tasks.title,
      dueDate: tasks.dueDate,
    })
    .from(tasks)
    .innerJoin(user, eq(user.id, tasks.assigneeId))
    .where(
      and(
        eq(user.active, true),
        eq(user.morningEmail, true),
        ne(tasks.status, 'done'),
        isNotNull(tasks.dueDate),
        lte(tasks.dueDate, today),
      ),
    )
    .orderBy(asc(tasks.dueDate), asc(tasks.title));

  const people = new Map<string, { name: string; email: string; tasks: DueTask[] }>();
  for (const row of due) {
    if (row.dueDate === null) continue;
    const person = people.get(row.userId) ?? { name: row.name, email: row.email, tasks: [] };
    person.tasks.push({ id: row.id, title: row.title, dueDate: row.dueDate });
    people.set(row.userId, person);
  }

  let emails = 0;
  let failed = 0;
  for (const [userId, person] of people) {
    const claimed = await db
      .insert(morningEmails)
      .values({ userId, day: today })
      .onConflictDoNothing()
      .returning({ userId: morningEmails.userId });
    if (claimed.length === 0) continue;

    try {
      await send({
        to: person.email,
        ...morningEmailFor({
          name: person.name,
          today,
          appUrl: env.BETTER_AUTH_URL,
          dueToday: person.tasks.filter((task) => task.dueDate === today),
          overdue: person.tasks.filter((task) => task.dueDate < today),
        }),
      });
      emails += 1;
    } catch (error) {
      await db
        .delete(morningEmails)
        .where(and(eq(morningEmails.userId, userId), eq(morningEmails.day, today)));
      failed += 1;
      console.error(`The morning email to person ${userId} was not sent:`, error);
    }
  }
  return { emails, failed };
}

import { and, eq, isNotNull, lte, ne } from 'drizzle-orm';
import { db } from '@/db';
import { tasks, user } from '@/db/schema';
import { addDays } from '@/lib/dates';
import type { NotificationKind } from '@/lib/notification-text';
import type { MailSender } from '@/server/mail/message';
import { notifyMany, type Notice } from '@/server/notifications/notify';
import { businessToday } from '@/server/today';

// The daily job: reminders on the bell for open tasks due tomorrow, due today
// and overdue, for active people. Each reminder has a key made of the task
// and its due date, so running the job again on the same day (or at the same
// moment) tells nobody twice, an overdue task is reminded once, and a new due
// date gets reminders of its own.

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

  return { day: today, reminders, emails: 0, failed: 0 };
}

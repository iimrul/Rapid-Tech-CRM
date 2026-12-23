import { and, desc, eq, gte, inArray, lte, sql, type SQL } from 'drizzle-orm';
import type { AnyPgColumn } from 'drizzle-orm/pg-core';
import { db } from '@/db';
import { clients, invoices, payments, projects, tasks, user } from '@/db/schema';
import {
  monthsBack,
  sameDaysLastMonth,
  thisMonthSoFar,
  weeksBack,
  type Period,
  type Span,
  type Week,
} from '@/lib/analytics';
import { SERVICE_TYPES, STAGES, type ServiceType } from '@/lib/project-stages';
import { assertAdmin } from '@/server/auth/permissions';
import type { Viewer } from '@/server/auth/viewer';
import { moneyTotals, receivedIn, receivedThisMonth } from '@/server/invoices/totals';
import { assertSignedIn } from '@/server/shared';

// The figures behind Analytics. Work and the team are for everyone who is
// signed in; money is for admins only. A day is the business's own day: a
// task finished at half past midnight in Dhaka counts on that new day,
// wherever the server's clock is.

/** How many weeks of finished tasks the chart shows. */
const WEEKS = 12;
/** How many clients the money table lists. */
const TOP_CLIENTS = 5;

/** How many rows, or how many of them meet the condition. */
const count = (condition?: SQL) =>
  (condition
    ? sql<number>`(count(*) filter (where ${condition}))::int`
    : sql<number>`count(*)::int`
  ).mapWith(Number);

const isOpen = sql`${tasks.status} <> 'done'`;
const isOverdue = (today: string) => sql`${isOpen} and ${tasks.dueDate} < ${today}`;
/** The day a task was finished, on the business's calendar. */
const finishedOn = (timeZone: string) =>
  sql`(${tasks.completedAt} at time zone ${timeZone}::text)::date`;
/** A reopened task has no finishing moment, and counts as open again. */
const finishedIn = (span: Span, timeZone: string) =>
  sql`${tasks.status} = 'done' and ${finishedOn(timeZone)} between ${span.from} and ${span.to}`;

/** Tasks marked done whose finishing moment falls in the span, by the business's calendar. */
export async function countFinishedTasks(
  viewer: Viewer,
  span: Span,
  timeZone: string,
): Promise<number> {
  assertSignedIn(viewer);
  const [row] = await db
    .select({ finished: count() })
    .from(tasks)
    .where(finishedIn(span, timeZone));
  return row.finished;
}

export type WorkFigures = {
  finishedThisMonth: number;
  finishedSameDaysLastMonth: number;
  /** Every task not done. */
  openTasks: number;
  /** Open, with a due date before today. */
  overdueTasks: number;
  activeProjects: number;
  /** Twelve weeks, oldest first. */
  finishedByWeek: (Week & { count: number })[];
  /** Active projects. */
  projectsByType: Record<ServiceType, number>;
  /** Active projects: five counts for each kind of work, by the position of the stage. */
  projectsByStage: Record<ServiceType, number[]>;
};

export async function workFigures(
  viewer: Viewer,
  today: string,
  timeZone: string,
): Promise<WorkFigures> {
  assertSignedIn(viewer);
  const weeks = weeksBack(today, WEEKS);
  const [finishedThisMonth, finishedSameDaysLastMonth, [open], finishedDays, active] =
    await Promise.all([
      countFinishedTasks(viewer, thisMonthSoFar(today), timeZone),
      countFinishedTasks(viewer, sameDaysLastMonth(today), timeZone),
      db.select({ tasks: count(isOpen), overdue: count(isOverdue(today)) }).from(tasks),
      db
        .select({ day: sql<string>`${finishedOn(timeZone)}::text`, finished: count() })
        .from(tasks)
        .where(finishedIn({ from: weeks[0].from, to: today }, timeZone))
        // By its place in the list: written out again, the day would carry the
        // time zone a second time, and the database would not see the two as one.
        .groupBy(sql`1`),
      db
        .select({ type: projects.serviceType, stage: projects.stage, projects: count() })
        .from(projects)
        .where(eq(projects.status, 'active'))
        .groupBy(projects.serviceType, projects.stage),
    ]);

  const projectsByStage = Object.fromEntries(
    SERVICE_TYPES.map((type) => [type, STAGES[type].map(() => 0)]),
  ) as Record<ServiceType, number[]>;
  for (const row of active) projectsByStage[row.type][row.stage] = row.projects;
  const projectsByType = Object.fromEntries(
    SERVICE_TYPES.map((type) => [type, sumOf(projectsByStage[type])]),
  ) as Record<ServiceType, number>;

  return {
    finishedThisMonth,
    finishedSameDaysLastMonth,
    openTasks: open.tasks,
    overdueTasks: open.overdue,
    activeProjects: sumOf(Object.values(projectsByType)),
    finishedByWeek: weeks.map((week) => ({
      ...week,
      count: sumOf(
        finishedDays
          .filter(({ day }) => day >= week.from && day <= week.to)
          .map(({ finished }) => finished),
      ),
    })),
    projectsByType,
    projectsByStage,
  };
}

const sumOf = (numbers: number[]): number => numbers.reduce((sum, number) => sum + number, 0);

/** An amount of money added up in the database, in minor units; nothing adds up to 0. */
const total = (expression: SQL) =>
  sql<number>`coalesce(sum(${expression}), 0)::bigint`.mapWith(Number);

export type TeamRow = { id: string; name: string; open: number; overdue: number; finished: number };

/**
 * One row for each active person, most open work first, then by name.
 * `finished` is what they finished within the period. Someone switched off
 * has no row; their tasks still count in workFigures.
 */
export async function teamFigures(
  viewer: Viewer,
  today: string,
  timeZone: string,
  period: Period,
): Promise<TeamRow[]> {
  assertSignedIn(viewer);
  const span: Span = { from: monthsBack(today, period)[0].from, to: today };
  // Someone with no task at all still has a row: every count is of tasks, and theirs are none.
  const open = count(isOpen);
  return db
    .select({
      id: user.id,
      name: user.name,
      open,
      overdue: count(isOverdue(today)),
      finished: count(finishedIn(span, timeZone)),
    })
    .from(user)
    .leftJoin(tasks, eq(tasks.assigneeId, user.id))
    .where(eq(user.active, true))
    .groupBy(user.id, user.name)
    .orderBy(desc(open), sql`lower(${user.name})`, user.id);
}

export type MoneyFigures = {
  invoicedThisMonth: number;
  invoicedSameDaysLastMonth: number;
  receivedThisMonth: number;
  receivedSameDaysLastMonth: number;
  outstanding: number;
  overdue: number;
  /** The months of the period, oldest first; the last is this month so far. */
  byMonth: { key: string; label: string; invoiced: number; received: number }[];
  /** At most five: the clients invoiced most in the period, with what they paid in it. */
  topClients: { id: string; name: string; invoiced: number; received: number }[];
};

const monthOf = (column: AnyPgColumn) => sql<string>`to_char(${column}, 'YYYY-MM')`;
/** Only what was sent counts, by its issue date. */
const issuedIn = (span: Span) =>
  and(
    eq(invoices.status, 'sent'),
    gte(invoices.issueDate, span.from),
    lte(invoices.issueDate, span.to),
  );
/** Every payment counts, by its own date. */
const paidIn = (span: Span) => and(gte(payments.date, span.from), lte(payments.date, span.to));

/** Admins only. Amounts in minor units, as everywhere. */
export async function moneyFigures(
  viewer: Viewer,
  today: string,
  period: Period,
): Promise<MoneyFigures> {
  assertSignedIn(viewer);
  assertAdmin(viewer);
  const months = monthsBack(today, period);
  const span: Span = { from: months[0].from, to: today };
  const lastMonth = sameDaysLastMonth(today);
  const invoiced = total(sql`${invoices.total}`);
  const received = total(sql`${payments.amount}`);

  const [totals, receivedNow, receivedBefore, [before], invoicedByMonth, receivedByMonth, top] =
    await Promise.all([
      // The same sums Invoices and Home show, so the three cannot disagree.
      moneyTotals(viewer, {}, today),
      receivedThisMonth(viewer, today),
      receivedIn(viewer, lastMonth),
      db.select({ invoiced }).from(invoices).where(issuedIn(lastMonth)),
      db
        .select({ key: monthOf(invoices.issueDate), invoiced })
        .from(invoices)
        .where(issuedIn(span))
        .groupBy(sql`1`),
      db
        .select({ key: monthOf(payments.date), received })
        .from(payments)
        .where(paidIn(span))
        .groupBy(sql`1`),
      db
        .select({ id: clients.id, name: clients.name, invoiced })
        .from(invoices)
        .innerJoin(clients, eq(clients.id, invoices.clientId))
        .where(issuedIn(span))
        .groupBy(clients.id, clients.name)
        .orderBy(desc(invoiced), sql`lower(${clients.name})`, clients.id)
        .limit(TOP_CLIENTS),
    ]);

  const receivedByClient =
    top.length === 0
      ? []
      : await db
          .select({ clientId: invoices.clientId, received })
          .from(payments)
          .innerJoin(invoices, eq(invoices.id, payments.invoiceId))
          .where(
            and(
              paidIn(span),
              inArray(
                invoices.clientId,
                top.map(({ id }) => id),
              ),
            ),
          )
          .groupBy(invoices.clientId);

  const byMonth = months.map(({ key, label }) => ({
    key,
    label,
    invoiced: invoicedByMonth.find((row) => row.key === key)?.invoiced ?? 0,
    received: receivedByMonth.find((row) => row.key === key)?.received ?? 0,
  }));

  return {
    // The last month of any period is this month, up to today.
    invoicedThisMonth: byMonth[byMonth.length - 1].invoiced,
    invoicedSameDaysLastMonth: before.invoiced,
    receivedThisMonth: receivedNow,
    receivedSameDaysLastMonth: receivedBefore,
    outstanding: totals.outstanding,
    overdue: totals.overdue,
    byMonth,
    topClients: top.map((client) => ({
      ...client,
      received: receivedByClient.find((row) => row.clientId === client.id)?.received ?? 0,
    })),
  };
}

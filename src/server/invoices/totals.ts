import { and, eq, gte, lte, sql, type SQL } from 'drizzle-orm';
import { db } from '@/db';
import { invoices, payments } from '@/db/schema';
import { thisMonthSoFar, type Span } from '@/lib/analytics';
import { assertAdmin } from '@/server/auth/permissions';
import type { Viewer } from '@/server/auth/viewer';
import { asId, assertSignedIn } from '@/server/shared';
import { paidByInvoice } from './paid';

// Money added up. Only what was sent counts (Sent, Partly paid and Paid):
// drafts and void invoices count toward nothing. Admins only.

export type MoneyTotals = {
  /** The totals of what was sent. */
  invoiced: number;
  /** What was paid on it. */
  paid: number;
  /** Invoiced less paid. */
  outstanding: number;
  /** What is still owed on invoices past their due date. */
  overdue: number;
};

const total = (expression: SQL) => sql<number>`coalesce(sum(${expression}), 0)::bigint`.mapWith(Number);

/** Everything, or one client's, or one project's. */
export async function moneyTotals(
  viewer: Viewer,
  scope: { clientId?: string; projectId?: string },
  today: string,
): Promise<MoneyTotals> {
  assertSignedIn(viewer);
  assertAdmin(viewer);
  const paid = paidByInvoice();
  const conditions: SQL[] = [eq(invoices.status, 'sent')];
  if (scope.clientId !== undefined) conditions.push(eq(invoices.clientId, asId(scope.clientId)));
  if (scope.projectId !== undefined) {
    conditions.push(eq(invoices.projectId, asId(scope.projectId)));
  }

  const [row] = await db
    .select({
      invoiced: total(sql`${invoices.total}`),
      paid: total(sql`${paid.amount}`),
      overdue: total(
        sql`case when ${invoices.dueDate} < ${today} then ${invoices.total} - ${paid.amount} else 0 end`,
      ),
    })
    .from(invoices)
    .leftJoin(paid.table, eq(paid.table.invoiceId, invoices.id))
    .where(and(...conditions));

  return { ...row, outstanding: row.invoiced - row.paid };
}

/** The payments dated within a stretch of days, both of its ends counted. */
export async function receivedIn(viewer: Viewer, span: Span): Promise<number> {
  assertSignedIn(viewer);
  assertAdmin(viewer);
  const [row] = await db
    .select({ received: total(sql`${payments.amount}`) })
    .from(payments)
    .where(and(gte(payments.date, span.from), lte(payments.date, span.to)));
  return row.received;
}

/** The payments dated from the first of this month to today. */
export async function receivedThisMonth(viewer: Viewer, today: string): Promise<number> {
  return receivedIn(viewer, thisMonthSoFar(today));
}

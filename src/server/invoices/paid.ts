import { eq, sql } from 'drizzle-orm';
import { db } from '@/db';
import { payments } from '@/db/schema';
import type { Transaction } from '@/server/shared';

/**
 * What has been paid on each invoice, to be joined to the invoices on
 * `table.invoiceId`. `amount` is what was paid: 0 when nothing was.
 */
export function paidByInvoice() {
  const table = db
    .select({
      invoiceId: payments.invoiceId,
      paid: sql<string>`sum(${payments.amount})::bigint`.as('paid'),
    })
    .from(payments)
    .groupBy(payments.invoiceId)
    .as('paid_by_invoice');
  const amount = sql<number>`coalesce(${table.paid}, 0)`.mapWith(Number);
  return { table, amount };
}

/** What has been paid on one invoice, read inside the transaction that holds it. */
export async function paidOf(tx: Transaction, invoiceId: string): Promise<number> {
  const [row] = await tx
    .select({ paid: sql<string>`coalesce(sum(${payments.amount}), 0)::bigint` })
    .from(payments)
    .where(eq(payments.invoiceId, invoiceId));
  return Number(row.paid);
}

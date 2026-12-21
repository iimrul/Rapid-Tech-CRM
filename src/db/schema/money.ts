import { sql } from 'drizzle-orm';
import {
  bigint,
  check,
  date,
  index,
  integer,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { PAYMENT_METHODS } from '../../lib/payments';
import { user } from './auth';
import { clients } from './clients';
import { projects } from './work';

// Money: invoices, their lines and the payments against them. Admins only.
// Amounts are whole minor units (cents); see src/lib/invoice-math.ts.

const createdAt = () => timestamp({ withTimezone: true }).notNull().defaultNow();
const updatedAt = () => timestamp({ withTimezone: true }).notNull().defaultNow();
const money = () => bigint({ mode: 'number' });

// Partly paid and Paid are not kept: they come from the payments.
export const invoiceStatus = pgEnum('invoice_status', ['draft', 'sent', 'void']);
export const paymentMethod = pgEnum('payment_method', PAYMENT_METHODS);

export const invoices = pgTable(
  'invoices',
  {
    id: uuid().primaryKey().defaultRandom(),
    // Given when the invoice is first marked as sent, and never changed:
    // the prefix and number as printed, and the number alone.
    number: text(),
    sequence: integer(),
    // A client with invoices cannot be deleted.
    clientId: uuid()
      .notNull()
      .references(() => clients.id, { onDelete: 'restrict' }),
    // A project that is deleted leaves its invoices, unlinked.
    projectId: uuid().references(() => projects.id, { onDelete: 'set null' }),
    status: invoiceStatus().notNull().default('draft'),
    issueDate: date({ mode: 'string' }).notNull(),
    dueDate: date({ mode: 'string' }).notNull(),
    // Worked out from the lines whenever they change (invoiceTotals).
    subtotal: money().notNull().default(0),
    discount: money().notNull().default(0),
    // In hundredths of a percent: 750 is 7.5 %.
    taxRate: integer().notNull().default(0),
    tax: money().notNull().default(0),
    total: money().notNull().default(0),
    notes: text(),
    sentAt: timestamp({ withTimezone: true }),
    voidedAt: timestamp({ withTimezone: true }),
    createdById: text()
      .notNull()
      .references(() => user.id),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex('invoices_number_unique').on(table.number),
    uniqueIndex('invoices_sequence_unique').on(table.sequence),
    // A draft has no number; anything sent (or voided after) has one.
    check(
      'invoices_numbered_once_sent',
      sql`(${table.status} = 'draft') = (${table.number} is null) and (${table.number} is null) = (${table.sequence} is null)`,
    ),
    check('invoices_due_after_issue', sql`${table.dueDate} >= ${table.issueDate}`),
    check(
      'invoices_amounts',
      sql`${table.discount} between 0 and ${table.subtotal} and ${table.tax} >= 0 and ${table.total} = ${table.subtotal} - ${table.discount} + ${table.tax}`,
    ),
    check('invoices_tax_rate', sql`${table.taxRate} between 0 and 10000`),
    index('invoices_client_id_idx').on(table.clientId),
    index('invoices_project_id_idx').on(table.projectId),
  ],
);

export const invoiceLines = pgTable(
  'invoice_lines',
  {
    id: uuid().primaryKey().defaultRandom(),
    invoiceId: uuid()
      .notNull()
      .references(() => invoices.id, { onDelete: 'cascade' }),
    position: integer().notNull(),
    description: text().notNull(),
    // In thousandths: 1.5 is 1500.
    quantity: integer().notNull(),
    unitPrice: money().notNull(),
    amount: money().notNull(),
  },
  (table) => [
    uniqueIndex('invoice_lines_position_unique').on(table.invoiceId, table.position),
    check('invoice_lines_quantity', sql`${table.quantity} > 0`),
    check('invoice_lines_amounts', sql`${table.unitPrice} >= 0 and ${table.amount} >= 0`),
  ],
);

export const payments = pgTable(
  'payments',
  {
    id: uuid().primaryKey().defaultRandom(),
    // Payments are never lost with an invoice: only a draft (which has none) is deleted.
    invoiceId: uuid()
      .notNull()
      .references(() => invoices.id, { onDelete: 'restrict' }),
    date: date({ mode: 'string' }).notNull(),
    amount: money().notNull(),
    method: paymentMethod().notNull(),
    reference: text(),
    note: text(),
    createdById: text()
      .notNull()
      .references(() => user.id),
    createdAt: createdAt(),
  },
  (table) => [
    check('payments_amount', sql`${table.amount} > 0`),
    index('payments_invoice_id_idx').on(table.invoiceId),
    index('payments_date_idx').on(table.date),
  ],
);

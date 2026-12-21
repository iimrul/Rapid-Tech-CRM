import { sql } from 'drizzle-orm';
import { check, customType, integer, pgTable, smallint, text, timestamp } from 'drizzle-orm/pg-core';

// The business's own details and choices: one row, kept by the admins.

/** Raw bytes (a small picture), as Postgres keeps them. */
const bytea = customType<{ data: Uint8Array; driverData: Buffer }>({
  dataType: () => 'bytea',
  toDriver: (value) => Buffer.from(value),
  fromDriver: (value) => Uint8Array.from(value),
});

export const settings = pgTable(
  'settings',
  {
    // Always 1: there is only ever this one row.
    id: smallint().primaryKey().default(1),
    businessName: text().notNull().default('Rapid Tech'),
    address: text(),
    phone: text(),
    email: text(),
    taxNumber: text(),
    currencyCode: text(),
    currencySymbol: text(),
    // None: numbers are the year and a count, as in 2026-1363.
    invoicePrefix: text().notNull().default(''),
    nextInvoiceNumber: integer().notNull().default(1),
    // In hundredths of a percent: 750 is 7.5 %.
    defaultTaxRate: integer().notNull().default(0),
    paymentInstructions: text(),
    // Empty: the BUSINESS_TIME_ZONE setting, or the machine's own zone.
    timeZone: text(),
    logo: bytea(),
    logoType: text(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check('settings_one_row', sql`${table.id} = 1`),
    check('settings_next_invoice_number', sql`${table.nextInvoiceNumber} >= 1`),
    check('settings_default_tax_rate', sql`${table.defaultTaxRate} between 0 and 10000`),
  ],
);

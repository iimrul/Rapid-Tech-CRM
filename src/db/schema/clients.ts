import { sql } from 'drizzle-orm';
import {
  boolean,
  index,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { user } from './auth';

// Clients (the companies we work for) and the people we talk to at each one.

const createdAt = () => timestamp({ withTimezone: true }).notNull().defaultNow();
const updatedAt = () => timestamp({ withTimezone: true }).notNull().defaultNow();

export const clientStatus = pgEnum('client_status', ['active', 'inactive']);

export const clients = pgTable(
  'clients',
  {
    id: uuid().primaryKey().defaultRandom(),
    name: text().notNull(),
    industry: text(),
    website: text(),
    address: text(),
    status: clientStatus().notNull().default('active'),
    // The team member who looks after this client. Accounts are never
    // deleted, so these two never point at nothing.
    ownerId: text().references(() => user.id),
    notes: text(),
    createdById: text()
      .notNull()
      .references(() => user.id),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    index('clients_name_lower_idx').on(sql`lower(${table.name})`),
    index('clients_owner_id_idx').on(table.ownerId),
  ],
);

export const contacts = pgTable(
  'contacts',
  {
    id: uuid().primaryKey().defaultRandom(),
    clientId: uuid()
      .notNull()
      .references(() => clients.id, { onDelete: 'cascade' }),
    name: text().notNull(),
    jobTitle: text(),
    email: text(),
    phone: text(),
    mobile: text(),
    isPrimary: boolean().notNull().default(false),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    index('contacts_client_id_idx').on(table.clientId),
    // At most one main contact per client, whatever the code above it does.
    uniqueIndex('contacts_one_primary_per_client')
      .on(table.clientId)
      .where(sql`${table.isPrimary}`),
  ],
);

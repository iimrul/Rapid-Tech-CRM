import { sql } from 'drizzle-orm';
import { bigint, check, index, pgEnum, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { LEAD_SOURCES, LEAD_STAGES } from '../../lib/lead-stages';
import { user } from './auth';
import { clients } from './clients';
import { serviceType } from './service-type';

// Sales: the people and companies that might become clients.

const createdAt = () => timestamp({ withTimezone: true }).notNull().defaultNow();
const updatedAt = () => timestamp({ withTimezone: true }).notNull().defaultNow();

export const leadStage = pgEnum('lead_stage', LEAD_STAGES);
export const leadSource = pgEnum('lead_source', LEAD_SOURCES);

export const leads = pgTable(
  'leads',
  {
    id: uuid().primaryKey().defaultRandom(),
    contactName: text().notNull(),
    company: text(),
    email: text(),
    phone: text(),
    source: leadSource(),
    // The kinds of work they are interested in: any of the three.
    services: serviceType().array().notNull().default(sql`'{}'`),
    // Money, for admins only: a whole number of the smallest currency unit.
    estimatedValue: bigint({ mode: 'number' }),
    ownerId: text().references(() => user.id),
    notes: text(),
    stage: leadStage().notNull().default('new'),
    // Why it was lost; only while it stands at Lost.
    lostReason: text(),
    // The client it was won into. Kept when the lead is reopened; a client
    // deleted later leaves the lead Won without a link.
    clientId: uuid().references(() => clients.id, { onDelete: 'set null' }),
    createdById: text()
      .notNull()
      .references(() => user.id),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    check('leads_value_not_negative', sql`${table.estimatedValue} >= 0`),
    index('leads_stage_idx').on(table.stage),
    index('leads_owner_id_idx').on(table.ownerId),
    index('leads_client_id_idx').on(table.clientId),
  ],
);

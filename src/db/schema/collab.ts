import { sql } from 'drizzle-orm';
import {
  check,
  date,
  index,
  integer,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';
import { NOTIFICATION_KINDS } from '../../lib/notification-text';
import { user } from './auth';
import { clients } from './clients';
import { leads } from './sales';
import { projects, tasks } from './work';

// Working together: what people add to the records they share. Each row
// belongs to exactly one lead, client, project or task, and goes when that
// record is deleted.

const createdAt = () => timestamp({ withTimezone: true }).notNull().defaultNow();

/** The four records a row can belong to. Exactly one is set (see the checks). */
const targetLinks = () => ({
  leadId: uuid().references(() => leads.id, { onDelete: 'cascade' }),
  clientId: uuid().references(() => clients.id, { onDelete: 'cascade' }),
  projectId: uuid().references(() => projects.id, { onDelete: 'cascade' }),
  taskId: uuid().references(() => tasks.id, { onDelete: 'cascade' }),
});

export const comments = pgTable(
  'comments',
  {
    id: uuid().primaryKey().defaultRandom(),
    body: text().notNull(),
    // People are never deleted, so an author always has a name.
    authorId: text()
      .notNull()
      .references(() => user.id),
    ...targetLinks(),
    createdAt: createdAt(),
    editedAt: timestamp({ withTimezone: true }),
  },
  (table) => [
    check(
      'comments_one_target',
      sql`num_nonnulls(${table.leadId}, ${table.clientId}, ${table.projectId}, ${table.taskId}) = 1`,
    ),
    check('comments_body_length', sql`char_length(${table.body}) between 1 and 5000`),
    index('comments_lead_id_idx').on(table.leadId),
    index('comments_client_id_idx').on(table.clientId),
    index('comments_project_id_idx').on(table.projectId),
    index('comments_task_id_idx').on(table.taskId),
  ],
);

// A file's bytes are kept outside the database (see src/server/files/storage.ts),
// under the row's id.
export const files = pgTable(
  'files',
  {
    id: uuid().primaryKey().defaultRandom(),
    name: text().notNull(),
    size: integer().notNull(),
    contentType: text().notNull(),
    addedById: text()
      .notNull()
      .references(() => user.id),
    ...targetLinks(),
    createdAt: createdAt(),
  },
  (table) => [
    check(
      'files_one_target',
      sql`num_nonnulls(${table.leadId}, ${table.clientId}, ${table.projectId}, ${table.taskId}) = 1`,
    ),
    check('files_size', sql`${table.size} between 1 and 26214400`),
    index('files_lead_id_idx').on(table.leadId),
    index('files_client_id_idx').on(table.clientId),
    index('files_project_id_idx').on(table.projectId),
    index('files_task_id_idx').on(table.taskId),
  ],
);

export const notificationKind = pgEnum('notification_kind', NOTIFICATION_KINDS);

// What the bell tells one person. A reminder carries a key ("due_today:<task>:
// <date>") so the daily job can run twice without telling anyone twice.
export const notifications = pgTable(
  'notifications',
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: text()
      .notNull()
      .references(() => user.id),
    kind: notificationKind().notNull(),
    taskId: uuid()
      .notNull()
      .references(() => tasks.id, { onDelete: 'cascade' }),
    actorId: text().references(() => user.id),
    dedupeKey: text().unique(),
    createdAt: createdAt(),
    readAt: timestamp({ withTimezone: true }),
  },
  (table) => [
    index('notifications_user_id_created_at_idx').on(table.userId, table.createdAt),
    index('notifications_task_id_idx').on(table.taskId),
  ],
);

// One row per person per day the morning email went out, taken before it is
// sent: a second run that day finds it and sends nothing.
export const morningEmails = pgTable(
  'morning_emails',
  {
    userId: text()
      .notNull()
      .references(() => user.id),
    day: date({ mode: 'string' }).notNull(),
    sentAt: createdAt(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.day] })],
);

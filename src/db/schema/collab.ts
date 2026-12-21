import { sql } from 'drizzle-orm';
import { check, index, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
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

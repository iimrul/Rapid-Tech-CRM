import { sql } from 'drizzle-orm';
import {
  type AnyPgColumn,
  bigint,
  check,
  date,
  index,
  jsonb,
  pgEnum,
  pgTable,
  smallint,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';
import { PROJECT_STATUSES } from '../../lib/project-stages';
import { REPEAT_UNITS } from '../../lib/repeat';
import { TASK_PRIORITIES, TASK_STATUSES } from '../../lib/task-labels';
import { user } from './auth';
import { clients } from './clients';
// Each file refers to the other only inside the callbacks below, so the loop is safe.
import { invoices } from './money';
import { leads } from './sales';
import { serviceType } from './service-type';

// The work itself: projects, the tasks to do, and the timeline of what
// happened. Accounts are never deleted, so a column that points at a person
// never points at nothing.

const createdAt = () => timestamp({ withTimezone: true }).notNull().defaultNow();
const updatedAt = () => timestamp({ withTimezone: true }).notNull().defaultNow();

export const projectStatus = pgEnum('project_status', PROJECT_STATUSES);
export const taskStatus = pgEnum('task_status', TASK_STATUSES);
// In this order, so that sorting by priority puts high last (or first, descending).
export const taskPriority = pgEnum('task_priority', TASK_PRIORITIES);

export const repeatUnit = pgEnum('repeat_unit', REPEAT_UNITS);
export const activityKind = pgEnum('activity_kind', [
  'client_created',
  'client_owner_changed',
  'project_created',
  'project_stage_changed',
  'project_owner_changed',
  'task_added',
  'task_completed',
  'lead_created',
  'lead_stage_changed',
  'lead_owner_changed',
  'lead_client_changed',
  // Money: written for admins' eyes only, and left out for everyone else.
  'invoice_created',
  'invoice_sent',
  'invoice_voided',
  'payment_recorded',
  'payment_deleted',
  // Working together: what was commented on, or given a file, never the words.
  'comment_added',
  'file_added',
]);

export const projects = pgTable(
  'projects',
  {
    id: uuid().primaryKey().defaultRandom(),
    name: text().notNull(),
    // A client with projects cannot be deleted from under them.
    clientId: uuid()
      .notNull()
      .references(() => clients.id, { onDelete: 'restrict' }),
    serviceType: serviceType().notNull(),
    // The position among the five stages of its kind of work.
    stage: smallint().notNull().default(0),
    status: projectStatus().notNull().default('active'),
    startDate: date({ mode: 'string' }),
    dueDate: date({ mode: 'string' }),
    ownerId: text().references(() => user.id),
    description: text(),
    // Money, for admins only: a whole number of the smallest currency unit.
    budget: bigint({ mode: 'number' }),
    createdById: text()
      .notNull()
      .references(() => user.id),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    check('projects_stage_check', sql`${table.stage} between 0 and 4`),
    check('projects_budget_check', sql`${table.budget} >= 0`),
    index('projects_client_id_idx').on(table.clientId),
    index('projects_owner_id_idx').on(table.ownerId),
    index('projects_name_lower_idx').on(sql`lower(${table.name})`),
    index('projects_status_due_date_idx').on(table.status, table.dueDate),
  ],
);

export const tasks = pgTable(
  'tasks',
  {
    id: uuid().primaryKey().defaultRandom(),
    title: text().notNull(),
    description: text(),
    assigneeId: text()
      .notNull()
      .references(() => user.id),
    dueDate: date({ mode: 'string' }),
    priority: taskPriority().notNull().default('medium'),
    status: taskStatus().notNull().default('todo'),
    // A task belongs to a project, a client or a lead, or to none of them.
    projectId: uuid().references(() => projects.id, { onDelete: 'cascade' }),
    clientId: uuid().references(() => clients.id, { onDelete: 'cascade' }),
    leadId: uuid().references(() => leads.id, { onDelete: 'cascade' }),
    completedAt: timestamp({ withTimezone: true }),
    createdById: text()
      .notNull()
      .references(() => user.id),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    // A task that repeats comes back every so many days, weeks or months,
    // counted from its anchor (its due date when the rhythm was last set).
    repeatEvery: smallint(),
    repeatUnit: repeatUnit(),
    repeatAnchor: date({ mode: 'string' }),
    // The occurrence this one follows. Unique: there is only ever one next.
    previousId: uuid()
      .unique()
      .references((): AnyPgColumn => tasks.id, { onDelete: 'set null' }),
  },
  (table) => [
    // Never two of them, whatever the code above it does.
    check(
      'tasks_one_link',
      sql`num_nonnulls(${table.projectId}, ${table.clientId}, ${table.leadId}) <= 1`,
    ),
    check('tasks_repeat_pair', sql`(${table.repeatEvery} is null) = (${table.repeatUnit} is null)`),
    check('tasks_repeat_every', sql`${table.repeatEvery} between 1 and 99`),
    check(
      'tasks_repeat_dates',
      sql`${table.repeatUnit} is null or (${table.dueDate} is not null and ${table.repeatAnchor} is not null)`,
    ),
    index('tasks_assignee_due_date_idx').on(table.assigneeId, table.dueDate),
    index('tasks_project_id_idx').on(table.projectId),
    index('tasks_client_id_idx').on(table.clientId),
    index('tasks_lead_id_idx').on(table.leadId),
    index('tasks_title_lower_idx').on(sql`lower(${table.title})`),
  ],
);

export const activity = pgTable(
  'activity',
  {
    id: uuid().primaryKey().defaultRandom(),
    kind: activityKind().notNull(),
    actorId: text()
      .notNull()
      .references(() => user.id),
    // Every record the line concerns: a project's line also names its client,
    // and a lead's line the client it was won into.
    clientId: uuid().references(() => clients.id, { onDelete: 'cascade' }),
    projectId: uuid().references(() => projects.id, { onDelete: 'cascade' }),
    leadId: uuid().references(() => leads.id, { onDelete: 'cascade' }),
    // A line outlives its task: "completed task X" stays after X is deleted.
    taskId: uuid().references(() => tasks.id, { onDelete: 'set null' }),
    // Only a draft is ever deleted, and its lines go with it.
    invoiceId: uuid().references(() => invoices.id, { onDelete: 'cascade' }),
    // Names as they were at the time. Never anything about money.
    detail: jsonb().$type<Record<string, string | null>>().notNull().default({}),
    // The clock, not the transaction's start: two lines written in one
    // transaction must still sort in the order they were written.
    createdAt: timestamp({ withTimezone: true })
      .notNull()
      .default(sql`clock_timestamp()`),
  },
  (table) => [
    index('activity_created_at_idx').on(table.createdAt),
    index('activity_client_id_created_at_idx').on(table.clientId, table.createdAt),
    index('activity_project_id_created_at_idx').on(table.projectId, table.createdAt),
    index('activity_lead_id_created_at_idx').on(table.leadId, table.createdAt),
    index('activity_invoice_id_idx').on(table.invoiceId),
  ],
);

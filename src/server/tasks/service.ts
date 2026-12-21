import { and, asc, desc, eq, ilike, isNotNull, lte, ne, or, sql, type SQL } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { db } from '@/db';
import { clients, comments, files, leads, projects, tasks, user } from '@/db/schema';
import { isPlainDate } from '@/lib/dates';
import { nextDueDate, type RepeatUnit } from '@/lib/repeat';
import type { TaskPriority, TaskStatus } from '@/lib/task-labels';
import { recordActivity } from '@/server/activity/record';
import { isAdmin } from '@/server/auth/permissions';
import type { Viewer } from '@/server/auth/viewer';
import { removeStoredFiles, storedFilesUnder } from '@/server/files/service';
import { notify } from '@/server/notifications/notify';
import { ForbiddenError, NotFoundError, RuleError } from '@/server/result';
import {
  asChosenId,
  asId,
  asPlainText,
  assertActivePerson,
  assertSignedIn,
  cleanSearch,
  type Transaction,
} from '@/server/shared';
import { refuseField } from '@/server/text-rules';
import { businessToday } from '@/server/today';
import { taskListStatusSchema, taskPrioritySchema, taskSchema, type TaskInput } from './schema';

// Tasks: one thing to do, for one person, optionally for a project, a client
// or a lead. Everyone signed in may see and edit them; a task is deleted by an
// admin or by the person who created it.

export {
  TASK_PRIORITY_LABELS,
  TASK_STATUS_LABELS,
  type TaskPriority,
  type TaskStatus,
} from '@/lib/task-labels';
export type { TaskInput } from './schema';

export type TaskSummary = {
  id: string;
  title: string;
  status: TaskStatus;
  priority: TaskPriority;
  dueDate: string | null;
  assigneeId: string;
  assigneeName: string;
  projectId: string | null;
  projectName: string | null;
  /** The client it is linked to, or its project's client. */
  clientId: string | null;
  clientName: string | null;
  /** The lead it is linked to, called by its company or else its contact. */
  leadId: string | null;
  leadName: string | null;
};

export type TaskDetail = TaskSummary & {
  description: string | null;
  /** What the task itself is linked to. A project's task shows its client too, but is linked to the project. */
  linkedTo: 'project' | 'client' | 'lead' | null;
  createdByName: string;
  completedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  /** An admin, or the person who created it. The server checks again when it is used. */
  canDelete: boolean;
  /** Every so many days, weeks or months; both null when it does not repeat. */
  repeatEvery: number | null;
  repeatUnit: RepeatUnit | null;
  /** Whether its next occurrence has been made (it repeats and was done). */
  hasNext: boolean;
};

export type TaskFilter = {
  search?: string;
  assigneeId?: string;
  /** `open` is everything not done. */
  status?: TaskStatus | 'open' | 'all';
  priority?: TaskPriority;
  projectId?: string;
  /** Tasks linked to this client directly or through one of its projects. */
  clientId?: string;
  leadId?: string;
  /** Only tasks with a due date on or before this day. */
  dueOnOrBefore?: string;
};

const ASSIGNEE_MUST_BE_ACTIVE = 'Choose an active team member.';
const ONE_LINK = 'Link a task to one project, client or lead.';
const CHOOSE_PROJECT = 'Choose a project from the list.';
const CHOOSE_CLIENT = 'Choose a client from the list.';
const CHOOSE_LEAD = 'Choose a lead from the list.';

const assignee = alias(user, 'assignee');
const creator = alias(user, 'creator');
const following = alias(tasks, 'following');

const NEEDS_DUE_DATE = 'A repeating task needs a due date.';
const NEXT_STARTED =
  'This task repeats, and its next one has already been started or has comments or files, ' +
  'so this one cannot be reopened.';
// The client a task is linked to itself, and the client of the project it is
// linked to. A task has at most one of the two.
const ownClient = alias(clients, 'own_client');
const projectClient = alias(clients, 'project_client');

// Exactly the fields of TaskSummary.
const summaryColumns = {
  id: tasks.id,
  title: tasks.title,
  status: tasks.status,
  priority: tasks.priority,
  dueDate: tasks.dueDate,
  assigneeId: tasks.assigneeId,
  assigneeName: assignee.name,
  projectId: tasks.projectId,
  projectName: projects.name,
  clientId: sql<string | null>`coalesce(${tasks.clientId}, ${projects.clientId})`,
  clientName: sql<string | null>`coalesce(${ownClient.name}, ${projectClient.name})`,
  leadId: tasks.leadId,
  leadName: sql<string | null>`coalesce(${leads.company}, ${leads.contactName})`,
};

/**
 * Where a task hangs, and the client its timeline lines belong to: its own,
 * its project's, or its lead's once the lead is won.
 */
type Link = {
  projectId: string | null;
  clientId: string | null;
  leadId: string | null;
  timelineClientId: string | null;
};

const NO_LINK: Link = { projectId: null, clientId: null, leadId: null, timelineClientId: null };

/**
 * Checks what a task is to be linked to: at most one of a project, a client
 * and a lead, and it must exist. Its row is held until the transaction ends,
 * so it cannot be deleted in the same moment.
 */
async function resolveLink(
  tx: Transaction,
  projectId: string | null,
  clientId: string | null,
  leadId: string | null,
): Promise<Link> {
  if ([projectId, clientId, leadId].filter((id) => id !== null).length > 1) {
    throw new RuleError(ONE_LINK);
  }

  if (projectId !== null) {
    const id = asChosenId(projectId, CHOOSE_PROJECT);
    const [project] = await tx
      .select({ clientId: projects.clientId })
      .from(projects)
      .where(eq(projects.id, id))
      .for('share');
    if (!project) throw new RuleError(CHOOSE_PROJECT);
    return { ...NO_LINK, projectId: id, timelineClientId: project.clientId };
  }

  if (clientId !== null) {
    const id = asChosenId(clientId, CHOOSE_CLIENT);
    const [client] = await tx
      .select({ id: clients.id })
      .from(clients)
      .where(eq(clients.id, id))
      .for('share');
    if (!client) throw new RuleError(CHOOSE_CLIENT);
    return { ...NO_LINK, clientId: id, timelineClientId: id };
  }

  if (leadId !== null) {
    const id = asChosenId(leadId, CHOOSE_LEAD);
    const [lead] = await tx
      .select({ clientId: leads.clientId })
      .from(leads)
      .where(eq(leads.id, id))
      .for('share');
    if (!lead) throw new RuleError(CHOOSE_LEAD);
    return { ...NO_LINK, leadId: id, timelineClientId: lead.clientId };
  }

  return NO_LINK;
}

/** The link a stored task has, for its timeline lines. */
async function storedLink(
  tx: Transaction,
  task: { projectId: string | null; clientId: string | null; leadId: string | null },
): Promise<Link> {
  if (task.projectId !== null) {
    const [project] = await tx
      .select({ clientId: projects.clientId })
      .from(projects)
      .where(eq(projects.id, task.projectId));
    return { ...NO_LINK, projectId: task.projectId, timelineClientId: project?.clientId ?? null };
  }
  if (task.leadId !== null) {
    const [lead] = await tx
      .select({ clientId: leads.clientId })
      .from(leads)
      .where(eq(leads.id, task.leadId));
    return { ...NO_LINK, leadId: task.leadId, timelineClientId: lead?.clientId ?? null };
  }
  return { ...NO_LINK, clientId: task.clientId, timelineClientId: task.clientId };
}

/**
 * Holds the task's row until the transaction ends, so two changes to it never
 * overlap: the second waits and then sees the first's result.
 */
async function lockTask(tx: Transaction, taskId: string) {
  const [current] = await tx
    .select({
      title: tasks.title,
      status: tasks.status,
      assigneeId: tasks.assigneeId,
      projectId: tasks.projectId,
      clientId: tasks.clientId,
      leadId: tasks.leadId,
      createdById: tasks.createdById,
      dueDate: tasks.dueDate,
      repeatEvery: tasks.repeatEvery,
      repeatUnit: tasks.repeatUnit,
      repeatAnchor: tasks.repeatAnchor,
    })
    .from(tasks)
    .where(eq(tasks.id, taskId))
    .for('update');
  if (!current) throw new NotFoundError();
  return current;
}

/** The rhythm as stored: a unit with an empty Every means every 1; no unit, no rhythm. */
function rhythmOf(unit: RepeatUnit | null, every: number | null) {
  return unit
    ? { repeatUnit: unit, repeatEvery: every ?? 1 }
    : { repeatUnit: null, repeatEvery: null };
}

/**
 * Makes the next occurrence of a repeating task that has just been done: the
 * same details, due on the next day of its rhythm that is after this one's
 * due date and not before `today`. Never a second one: the link back to this
 * task is unique. No timeline line: it is the same task coming back.
 *
 * `today` is read by the caller before its transaction. Read in here, it would
 * take a second connection while the transaction holds one, and enough of
 * those at the same moment would wait for each other for ever.
 */
async function startNext(tx: Transaction, taskId: string, today: string): Promise<void> {
  const [task] = await tx
    .select({
      title: tasks.title,
      description: tasks.description,
      assigneeId: tasks.assigneeId,
      priority: tasks.priority,
      projectId: tasks.projectId,
      clientId: tasks.clientId,
      leadId: tasks.leadId,
      createdById: tasks.createdById,
      dueDate: tasks.dueDate,
      repeatEvery: tasks.repeatEvery,
      repeatUnit: tasks.repeatUnit,
      repeatAnchor: tasks.repeatAnchor,
    })
    .from(tasks)
    .where(eq(tasks.id, taskId));
  const { dueDate, repeatEvery: every, repeatUnit: unit, repeatAnchor: anchor } = task;
  if (!dueDate || !every || !unit || !anchor) return;

  await tx
    .insert(tasks)
    .values({
      ...task,
      dueDate: nextDueDate({ anchor, every, unit, currentDue: dueDate, today }),
      status: 'todo',
      previousId: taskId,
    })
    .onConflictDoNothing({ target: tasks.previousId });
}

/**
 * Before a done task is reopened: its next occurrence goes, while nobody has
 * touched it (still To do, no comments, no files). Otherwise it stays, and
 * the reopening is refused.
 */
async function removeUntouchedNext(tx: Transaction, taskId: string): Promise<void> {
  const [next] = await tx
    .select({ id: tasks.id, status: tasks.status })
    .from(tasks)
    .where(eq(tasks.previousId, taskId))
    .for('update');
  if (!next) return;
  const [comment] = await tx
    .select({ id: comments.id })
    .from(comments)
    .where(eq(comments.taskId, next.id))
    .limit(1);
  const [file] = await tx
    .select({ id: files.id })
    .from(files)
    .where(eq(files.taskId, next.id))
    .limit(1);
  if (next.status !== 'todo' || comment || file) throw new RuleError(NEXT_STARTED);
  await tx.delete(tasks).where(eq(tasks.id, next.id));
}

async function recordCompleted(
  tx: Transaction,
  viewer: Viewer,
  taskId: string,
  title: string,
  link: Link,
): Promise<void> {
  await recordActivity(tx, {
    kind: 'task_completed',
    actorId: viewer.id,
    taskId,
    projectId: link.projectId,
    leadId: link.leadId,
    clientId: link.timelineClientId,
    detail: { title },
  });
}

/**
 * Tasks by due date, the earliest first and those without one last; then the
 * most pressing; then by title. Shows what is not done unless asked otherwise.
 */
export async function listTasks(viewer: Viewer, filter: TaskFilter = {}): Promise<TaskSummary[]> {
  assertSignedIn(viewer);
  const status = taskListStatusSchema.parse(filter.status ?? 'open');
  const search = cleanSearch(filter.search);

  const conditions: (SQL | undefined)[] = [];
  if (status === 'open') conditions.push(ne(tasks.status, 'done'));
  else if (status !== 'all') conditions.push(eq(tasks.status, status));
  if (filter.assigneeId !== undefined) {
    conditions.push(eq(tasks.assigneeId, String(filter.assigneeId)));
  }
  if (filter.priority !== undefined) {
    conditions.push(eq(tasks.priority, taskPrioritySchema.parse(filter.priority)));
  }
  if (filter.projectId !== undefined) conditions.push(eq(tasks.projectId, asId(filter.projectId)));
  if (filter.clientId !== undefined) {
    const clientId = asId(filter.clientId);
    conditions.push(or(eq(tasks.clientId, clientId), eq(projects.clientId, clientId)));
  }
  if (filter.leadId !== undefined) conditions.push(eq(tasks.leadId, asId(filter.leadId)));
  if (filter.dueOnOrBefore !== undefined) {
    if (typeof filter.dueOnOrBefore !== 'string' || !isPlainDate(filter.dueOnOrBefore)) {
      throw new RuleError('Enter a real date.');
    }
    conditions.push(and(isNotNull(tasks.dueDate), lte(tasks.dueDate, filter.dueOnOrBefore)));
  }
  if (search !== '') conditions.push(ilike(tasks.title, `%${asPlainText(search)}%`));

  return (
    db
      .select(summaryColumns)
      .from(tasks)
      .innerJoin(assignee, eq(assignee.id, tasks.assigneeId))
      .leftJoin(projects, eq(projects.id, tasks.projectId))
      .leftJoin(ownClient, eq(ownClient.id, tasks.clientId))
      .leftJoin(projectClient, eq(projectClient.id, projects.clientId))
      .leftJoin(leads, eq(leads.id, tasks.leadId))
      .where(and(...conditions))
      // Ascending puts "no date" last. Priorities sort low, medium, high.
      .orderBy(asc(tasks.dueDate), desc(tasks.priority), sql`lower(${tasks.title})`, tasks.id)
  );
}

export async function getTask(viewer: Viewer, id: string): Promise<TaskDetail> {
  assertSignedIn(viewer);
  const taskId = asId(id);

  const [task] = await db
    .select({
      ...summaryColumns,
      description: tasks.description,
      ownClientId: tasks.clientId,
      createdById: tasks.createdById,
      createdByName: creator.name,
      completedAt: tasks.completedAt,
      createdAt: tasks.createdAt,
      updatedAt: tasks.updatedAt,
      repeatEvery: tasks.repeatEvery,
      repeatUnit: tasks.repeatUnit,
      nextId: following.id,
    })
    .from(tasks)
    .innerJoin(assignee, eq(assignee.id, tasks.assigneeId))
    .innerJoin(creator, eq(creator.id, tasks.createdById))
    .leftJoin(projects, eq(projects.id, tasks.projectId))
    .leftJoin(ownClient, eq(ownClient.id, tasks.clientId))
    .leftJoin(projectClient, eq(projectClient.id, projects.clientId))
    .leftJoin(leads, eq(leads.id, tasks.leadId))
    .leftJoin(following, eq(following.previousId, tasks.id))
    .where(eq(tasks.id, taskId));
  if (!task) throw new NotFoundError();

  const { ownClientId, createdById, nextId, ...shown } = task;
  return {
    ...shown,
    linkedTo: task.projectId ? 'project' : ownClientId ? 'client' : task.leadId ? 'lead' : null,
    canDelete: isAdmin(viewer) || createdById === viewer.id,
    hasNext: nextId !== null,
  };
}

/** A new task is to do, at medium priority, unless it says otherwise. */
export async function createTask(viewer: Viewer, input: TaskInput): Promise<{ id: string }> {
  assertSignedIn(viewer);
  const task = taskSchema.parse(input);
  const status = task.status ?? 'todo';
  const rhythm = rhythmOf(task.repeatUnit ?? null, task.repeatEvery ?? null);
  if (rhythm.repeatUnit && !task.dueDate) refuseField('dueDate', NEEDS_DUE_DATE);
  const today = await businessToday(); // before the transaction: see startNext

  return db.transaction(async (tx) => {
    await assertActivePerson(tx, task.assigneeId, ASSIGNEE_MUST_BE_ACTIVE);
    const link = await resolveLink(
      tx,
      task.projectId ?? null,
      task.clientId ?? null,
      task.leadId ?? null,
    );

    const [created] = await tx
      .insert(tasks)
      .values({
        ...task,
        priority: task.priority ?? 'medium',
        status,
        projectId: link.projectId,
        clientId: link.clientId,
        leadId: link.leadId,
        completedAt: status === 'done' ? new Date() : null,
        createdById: viewer.id,
        ...rhythm,
        // The rhythm is counted from the first due date.
        repeatAnchor: rhythm.repeatUnit ? task.dueDate : null,
      })
      .returning({ id: tasks.id });

    await recordActivity(tx, {
      kind: 'task_added',
      actorId: viewer.id,
      taskId: created.id,
      projectId: link.projectId,
      leadId: link.leadId,
      clientId: link.timelineClientId,
      detail: { title: task.title },
    });
    // Someone given a task by someone else is told; a task for yourself is not news.
    if (task.assigneeId !== viewer.id) {
      await notify(tx, {
        userId: task.assigneeId,
        kind: 'task_assigned',
        taskId: created.id,
        actorId: viewer.id,
      });
    }
    if (status === 'done') {
      await recordCompleted(tx, viewer, created.id, task.title, link);
      await startNext(tx, created.id, today);
    }
    return created;
  });
}

/** Changes what is given, clears what is given empty, and leaves the rest. */
export async function updateTask(
  viewer: Viewer,
  id: string,
  input: Partial<TaskInput>,
): Promise<void> {
  assertSignedIn(viewer);
  const taskId = asId(id);
  // Only what is given is changed; a title, when given, must still be a title.
  const changes = taskSchema.partial().parse(input);
  const today = await businessToday(); // before the transaction: see startNext

  await db.transaction(async (tx) => {
    const current = await lockTask(tx, taskId);
    const set: Partial<typeof tasks.$inferInsert> = { ...changes, updatedAt: new Date() };

    // Someone who was deactivated after being given the task may keep it;
    // only a newly chosen person has to be active.
    if (changes.assigneeId !== undefined && changes.assigneeId !== current.assigneeId) {
      await assertActivePerson(tx, changes.assigneeId, ASSIGNEE_MUST_BE_ACTIVE);
      if (changes.assigneeId !== viewer.id) {
        await notify(tx, {
          userId: changes.assigneeId,
          kind: 'task_assigned',
          taskId,
          actorId: viewer.id,
        });
      }
    }

    // The links are judged on what will be stored, so also when only one of
    // the three is changed.
    let link: Link | null = null;
    if (
      changes.projectId !== undefined ||
      changes.clientId !== undefined ||
      changes.leadId !== undefined
    ) {
      link = await resolveLink(
        tx,
        changes.projectId !== undefined ? changes.projectId : current.projectId,
        changes.clientId !== undefined ? changes.clientId : current.clientId,
        changes.leadId !== undefined ? changes.leadId : current.leadId,
      );
      set.projectId = link.projectId;
      set.clientId = link.clientId;
      set.leadId = link.leadId;
    }

    // The rhythm is judged on what will be stored. A new due date or a new
    // rhythm counts again from that due date.
    const rhythm = rhythmOf(
      changes.repeatUnit !== undefined ? changes.repeatUnit : current.repeatUnit,
      changes.repeatEvery !== undefined ? changes.repeatEvery : current.repeatEvery,
    );
    const dueDate = changes.dueDate !== undefined ? changes.dueDate : current.dueDate;
    if (rhythm.repeatUnit && !dueDate) refuseField('dueDate', NEEDS_DUE_DATE);
    const recounted =
      dueDate !== current.dueDate ||
      rhythm.repeatUnit !== current.repeatUnit ||
      rhythm.repeatEvery !== current.repeatEvery;
    Object.assign(set, rhythm, {
      repeatAnchor: rhythm.repeatUnit
        ? recounted || !current.repeatAnchor
          ? dueDate
          : current.repeatAnchor
        : null,
    });

    // Moving the status to Done, or away from it, is the same as the Done
    // tick and Reopen.
    let done = false;
    if (changes.status !== undefined && changes.status !== current.status) {
      if (changes.status === 'done') {
        set.completedAt = new Date();
        await recordCompleted(
          tx,
          viewer,
          taskId,
          changes.title ?? current.title,
          link ?? (await storedLink(tx, current)),
        );
        done = true;
      } else if (current.status === 'done') {
        await removeUntouchedNext(tx, taskId);
        set.completedAt = null;
      }
    }

    await tx.update(tasks).set(set).where(eq(tasks.id, taskId));
    // Made from what was just saved, so the next one has the new details.
    if (done) await startNext(tx, taskId, today);
  });
}

/** Marks the task done. On a task already done (a second click) it does nothing. */
export async function completeTask(viewer: Viewer, id: string): Promise<void> {
  assertSignedIn(viewer);
  const taskId = asId(id);
  const today = await businessToday(); // before the transaction: see startNext

  await db.transaction(async (tx) => {
    const current = await lockTask(tx, taskId);
    if (current.status === 'done') return;

    const now = new Date();
    await tx
      .update(tasks)
      .set({ status: 'done', completedAt: now, updatedAt: now })
      .where(eq(tasks.id, taskId));
    await recordCompleted(tx, viewer, taskId, current.title, await storedLink(tx, current));
    await startNext(tx, taskId, today);
  });
}

/** Puts a done task back to "to do". On a task that is not done it does nothing. */
export async function reopenTask(viewer: Viewer, id: string): Promise<void> {
  assertSignedIn(viewer);
  const taskId = asId(id);

  await db.transaction(async (tx) => {
    const current = await lockTask(tx, taskId);
    if (current.status !== 'done') return;

    await removeUntouchedNext(tx, taskId);
    await tx
      .update(tasks)
      .set({ status: 'todo', completedAt: null, updatedAt: new Date() })
      .where(eq(tasks.id, taskId));
  });
}

/** Removes the task for good. Its timeline lines stay. An admin, or the person who created it. */
export async function deleteTask(viewer: Viewer, id: string): Promise<void> {
  assertSignedIn(viewer);
  const taskId = asId(id);

  const stored = await db.transaction(async (tx) => {
    const current = await lockTask(tx, taskId);
    if (!isAdmin(viewer) && current.createdById !== viewer.id) throw new ForbiddenError();
    // Its files go with it: their bytes are removed below.
    const under = await storedFilesUnder(tx, { taskId });
    await tx.delete(tasks).where(eq(tasks.id, taskId));
    return under;
  });
  await removeStoredFiles(stored);
}

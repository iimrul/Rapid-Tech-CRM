import { and, eq, ilike, isNotNull, lte, or, sql, type SQL } from 'drizzle-orm';
import { db } from '@/db';
import { activity, clients, invoices, projects, tasks, user } from '@/db/schema';
import { addDays, isPlainDate } from '@/lib/dates';
import {
  LAST_STAGE,
  stageName,
  statusAfterStage,
  type ProjectStatus,
  type ServiceType,
} from '@/lib/project-stages';
import { nameOfPerson, recordActivity } from '@/server/activity/record';
import { assertAdmin, canSeeMoney, withoutMoney } from '@/server/auth/permissions';
import type { Viewer } from '@/server/auth/viewer';
import type { ClientStatus } from '@/server/clients/service';
import { removeStoredFiles, storedFilesUnder } from '@/server/files/service';
import { ForbiddenError, NotFoundError, RuleError } from '@/server/result';
import { refuseField } from '@/server/text-rules';
import {
  asChosenId,
  asId,
  asPlainText,
  assertActivePerson,
  assertSignedIn,
  cleanSearch,
  type Transaction,
} from '@/server/shared';
import {
  projectListStatusSchema,
  projectSchema,
  projectStatusChangeSchema,
  serviceTypeSchema,
  stageSchema,
  type ProjectInput,
  type ProjectStatusChange,
} from './schema';

// Projects: a piece of work for a client that moves along the five stages of
// its kind of work. Everyone signed in may see and edit them; only admins
// delete one, and only admins see or set its budget.

export type { ProjectInput, ProjectStatusChange } from './schema';

export type ProjectSummary = {
  id: string;
  name: string;
  clientId: string;
  clientName: string;
  serviceType: ServiceType;
  stage: number;
  status: ProjectStatus;
  dueDate: string | null;
  ownerName: string | null;
};

export type ProjectDetail = {
  id: string;
  name: string;
  clientId: string;
  clientName: string;
  clientStatus: ClientStatus;
  serviceType: ServiceType;
  stage: number;
  status: ProjectStatus;
  startDate: string | null;
  dueDate: string | null;
  ownerId: string | null;
  ownerName: string | null;
  description: string | null;
  taskCount: number;
  tasksDone: number;
  createdAt: Date;
  updatedAt: Date;
  /** Money: there for an admin, absent for anyone else. */
  budget?: number | null;
};

export type ProjectFilter = {
  search?: string;
  status?: ProjectStatus | 'all';
  serviceType?: ServiceType;
  clientId?: string;
  ownerId?: string;
};

const CHOOSE_CLIENT = 'Choose a client.';
const CLIENT_IS_INACTIVE = 'This client is inactive. Set it to Active before adding a project.';
const OWNER_MUST_BE_ACTIVE = 'Choose an active team member as owner.';
const DATES_BACKWARDS = 'The due date cannot be before the start date.';
const DEFAULT_DUE_SOON_DAYS = 14;

// Exactly the fields of ProjectSummary. The budget is not among them: no list
// carries money, for anyone.
const summaryColumns = {
  id: projects.id,
  name: projects.name,
  clientId: projects.clientId,
  clientName: clients.name,
  serviceType: projects.serviceType,
  stage: projects.stage,
  status: projects.status,
  dueDate: projects.dueDate,
  ownerName: user.name,
};

function summaries() {
  return db
    .select(summaryColumns)
    .from(projects)
    .innerJoin(clients, eq(clients.id, projects.clientId))
    .leftJoin(user, eq(user.id, projects.ownerId));
}

/**
 * Only admins handle money. A budget sent by anyone else, whatever it says
 * (even empty, which would clear it), stops the whole request.
 */
function assertMaySendBudget(viewer: Viewer, input: Partial<ProjectInput>): void {
  if (input.budget !== undefined && !canSeeMoney(viewer)) throw new ForbiddenError();
}

function assertDatesInOrder(startDate: string | null, dueDate: string | null): void {
  if (startDate && dueDate && dueDate < startDate) throw new RuleError(DATES_BACKWARDS);
}

/**
 * Holds the project's row until the transaction ends, so two changes to it
 * never overlap: the second waits and then sees the first's result.
 */
/**
 * A project with invoices stays with its client: they are billed to that
 * client, and its totals would no longer add up. A member is not told why.
 */
async function assertWithoutInvoices(tx: Transaction, viewer: Viewer, projectId: string) {
  const [invoice] = await tx
    .select({ id: invoices.id })
    .from(invoices)
    .where(eq(invoices.projectId, projectId))
    .limit(1);
  if (invoice) {
    refuseField(
      'clientId',
      canSeeMoney(viewer)
        ? 'This project has invoices, so it stays with its client.'
        : 'This project stays with its client. Ask an admin to move it.',
    );
  }
}

async function lockProject(tx: Transaction, projectId: string) {
  const [current] = await tx
    .select({
      clientId: projects.clientId,
      serviceType: projects.serviceType,
      stage: projects.stage,
      status: projects.status,
      startDate: projects.startDate,
      dueDate: projects.dueDate,
      ownerId: projects.ownerId,
    })
    .from(projects)
    .where(eq(projects.id, projectId))
    .for('update');
  if (!current) throw new NotFoundError();
  return current;
}

/**
 * The client a project is being given to: it must exist and be active. Its
 * row is held until the transaction ends, so it cannot be deleted in the
 * same moment (a delete waits, and then finds the new project).
 */
async function lockClientForProject(tx: Transaction, chosen: string): Promise<string> {
  const clientId = asChosenId(chosen, CHOOSE_CLIENT);
  const [client] = await tx
    .select({ status: clients.status })
    .from(clients)
    .where(eq(clients.id, clientId))
    .for('share');
  if (!client) throw new RuleError(CHOOSE_CLIENT);
  if (client.status !== 'active') throw new RuleError(CLIENT_IS_INACTIVE);
  return clientId;
}

/** Projects ordered by name. Shows active ones unless asked otherwise. */
export async function listProjects(
  viewer: Viewer,
  filter: ProjectFilter = {},
): Promise<ProjectSummary[]> {
  assertSignedIn(viewer);
  const status = projectListStatusSchema.parse(filter.status ?? 'active');
  const search = cleanSearch(filter.search);

  const conditions: (SQL | undefined)[] = [];
  if (status !== 'all') conditions.push(eq(projects.status, status));
  if (filter.serviceType !== undefined) {
    conditions.push(eq(projects.serviceType, serviceTypeSchema.parse(filter.serviceType)));
  }
  if (filter.clientId !== undefined) conditions.push(eq(projects.clientId, asId(filter.clientId)));
  if (filter.ownerId !== undefined) conditions.push(eq(projects.ownerId, String(filter.ownerId)));
  if (search !== '') {
    const pattern = `%${asPlainText(search)}%`;
    conditions.push(or(ilike(projects.name, pattern), ilike(clients.name, pattern)));
  }

  return summaries()
    .where(and(...conditions))
    .orderBy(sql`lower(${projects.name})`, projects.id);
}

/** One project, with how many tasks it has. The budget is there for admins only. */
export async function getProject(viewer: Viewer, id: string): Promise<ProjectDetail> {
  assertSignedIn(viewer);
  const projectId = asId(id);

  const [project] = await db
    .select({
      id: projects.id,
      name: projects.name,
      clientId: projects.clientId,
      clientName: clients.name,
      clientStatus: clients.status,
      serviceType: projects.serviceType,
      stage: projects.stage,
      status: projects.status,
      startDate: projects.startDate,
      dueDate: projects.dueDate,
      ownerId: projects.ownerId,
      ownerName: user.name,
      description: projects.description,
      taskCount: sql<number>`(select count(*)::int from ${tasks} where ${tasks.projectId} = ${projects.id})`,
      tasksDone: sql<number>`(select count(*)::int from ${tasks} where ${tasks.projectId} = ${projects.id} and ${tasks.status} = 'done')`,
      createdAt: projects.createdAt,
      updatedAt: projects.updatedAt,
      budget: projects.budget,
    })
    .from(projects)
    .innerJoin(clients, eq(clients.id, projects.clientId))
    .leftJoin(user, eq(user.id, projects.ownerId))
    .where(eq(projects.id, projectId));
  if (!project) throw new NotFoundError();

  return withoutMoney(viewer, project, ['budget']);
}

/** A new project starts active, at the first stage of its kind of work. */
export async function createProject(viewer: Viewer, input: ProjectInput): Promise<{ id: string }> {
  assertSignedIn(viewer);
  assertMaySendBudget(viewer, input);
  const project = projectSchema.parse(input);
  assertDatesInOrder(project.startDate ?? null, project.dueDate ?? null);

  return db.transaction(async (tx) => {
    const clientId = await lockClientForProject(tx, project.clientId);
    if (project.ownerId) await assertActivePerson(tx, project.ownerId, OWNER_MUST_BE_ACTIVE);

    const [created] = await tx
      .insert(projects)
      .values({ ...project, clientId, stage: 0, status: 'active', createdById: viewer.id })
      .returning({ id: projects.id });

    await recordActivity(tx, {
      kind: 'project_created',
      actorId: viewer.id,
      clientId,
      projectId: created.id,
      detail: { name: project.name },
    });
    return created;
  });
}

/** Changes what is given, clears what is given empty, and leaves the rest. */
export async function updateProject(
  viewer: Viewer,
  id: string,
  input: Partial<ProjectInput>,
): Promise<void> {
  assertSignedIn(viewer);
  assertMaySendBudget(viewer, input);
  const projectId = asId(id);
  // Only what is given is changed; a name, when given, must still be a name.
  const changes = projectSchema.partial().parse(input);

  await db.transaction(async (tx) => {
    const current = await lockProject(tx, projectId);
    const set: Partial<typeof projects.$inferInsert> = { ...changes, updatedAt: new Date() };

    // The dates are judged on what will be stored, so also when only one of
    // the two is changed.
    assertDatesInOrder(
      changes.startDate !== undefined ? changes.startDate : current.startDate,
      changes.dueDate !== undefined ? changes.dueDate : current.dueDate,
    );

    // The client it has may stay, even one set inactive since; only a newly
    // chosen client must exist and be active.
    let clientId = current.clientId;
    if (changes.clientId !== undefined) {
      const chosen = asChosenId(changes.clientId, CHOOSE_CLIENT);
      if (chosen !== current.clientId) {
        await assertWithoutInvoices(tx, viewer, projectId);
        clientId = await lockClientForProject(tx, chosen);
        // The project's timeline moves with it.
        await tx.update(activity).set({ clientId }).where(eq(activity.projectId, projectId));
      }
      set.clientId = clientId;
    }

    // Someone who was deactivated after becoming owner may stay; only a newly
    // chosen owner has to be active.
    if (changes.ownerId !== undefined && changes.ownerId !== current.ownerId) {
      if (changes.ownerId) await assertActivePerson(tx, changes.ownerId, OWNER_MUST_BE_ACTIVE);
      await recordActivity(tx, {
        kind: 'project_owner_changed',
        actorId: viewer.id,
        clientId,
        projectId,
        detail: {
          from: await nameOfPerson(tx, current.ownerId),
          to: await nameOfPerson(tx, changes.ownerId),
        },
      });
    }

    // Another kind of work has other stages: the project starts again at the first.
    if (changes.serviceType !== undefined && changes.serviceType !== current.serviceType) {
      set.stage = 0;
      set.status = statusAfterStage(current.status, 0);
      await recordActivity(tx, {
        kind: 'project_stage_changed',
        actorId: viewer.id,
        clientId,
        projectId,
        detail: {
          from: stageName(current.serviceType, current.stage),
          to: stageName(changes.serviceType, 0),
        },
      });
    }

    await tx.update(projects).set(set).where(eq(projects.id, projectId));
  });
}

/**
 * Moves the project to a stage of its kind of work. Reaching the last stage
 * completes it; moving a completed project back makes it active again.
 */
export async function setProjectStage(viewer: Viewer, id: string, stage: number): Promise<void> {
  assertSignedIn(viewer);
  const projectId = asId(id);
  const next = stageSchema.parse(stage);

  await db.transaction(async (tx) => {
    const current = await lockProject(tx, projectId);
    // Already there (a second click, or a colleague got there first): nothing to do.
    if (current.stage === next) return;

    await tx
      .update(projects)
      .set({ stage: next, status: statusAfterStage(current.status, next), updatedAt: new Date() })
      .where(eq(projects.id, projectId));
    await recordActivity(tx, {
      kind: 'project_stage_changed',
      actorId: viewer.id,
      clientId: current.clientId,
      projectId,
      detail: {
        from: stageName(current.serviceType, current.stage),
        to: stageName(current.serviceType, next),
      },
    });
  });
}

/**
 * Puts a project on hold, cancels it, or resumes it. Neither moves the stage.
 * Resuming a project that stands at its last stage gives Completed.
 */
export async function setProjectStatus(
  viewer: Viewer,
  id: string,
  to: ProjectStatusChange,
): Promise<void> {
  assertSignedIn(viewer);
  const projectId = asId(id);
  const change = projectStatusChangeSchema.parse(to);

  await db.transaction(async (tx) => {
    const current = await lockProject(tx, projectId);
    const resumed: ProjectStatus = current.stage === LAST_STAGE ? 'completed' : 'active';
    const status = change === 'resumed' ? resumed : change;
    if (status === current.status) return;

    await tx
      .update(projects)
      .set({ status, updatedAt: new Date() })
      .where(eq(projects.id, projectId));
  });
}

/** Removes the project with its tasks and its timeline lines, for good. Admins only. */
export async function deleteProject(viewer: Viewer, id: string): Promise<void> {
  assertSignedIn(viewer);
  assertAdmin(viewer);
  const projectId = asId(id);

  const stored = await db.transaction(async (tx) => {
    await lockProject(tx, projectId);
    // Its files and its tasks' files go with it: their bytes are removed below.
    const under = await storedFilesUnder(tx, { projectId });
    // Its invoices outlive it, and so does what their timeline says: what was
    // sent and paid stays on the client's timeline.
    await tx
      .update(activity)
      .set({ projectId: null })
      .where(and(eq(activity.projectId, projectId), isNotNull(activity.invoiceId)));
    await tx.delete(projects).where(eq(projects.id, projectId));
    return under;
  });
  await removeStoredFiles(stored);
}

/** How many active projects there are of each kind of work. */
export async function countActiveProjectsByType(
  viewer: Viewer,
): Promise<Record<ServiceType, number>> {
  assertSignedIn(viewer);
  const rows = await db
    .select({ serviceType: projects.serviceType, count: sql<number>`count(*)::int` })
    .from(projects)
    .where(eq(projects.status, 'active'))
    .groupBy(projects.serviceType);

  const counts: Record<ServiceType, number> = {
    web_software: 0,
    marketing_design: 0,
    it_support: 0,
  };
  for (const row of rows) counts[row.serviceType] = row.count;
  return counts;
}

/**
 * Active projects due on or before `today` plus that many days (14 unless
 * given), those already overdue included, the earliest first.
 */
export async function listProjectsDueSoon(
  viewer: Viewer,
  today: string,
  days: number = DEFAULT_DUE_SOON_DAYS,
): Promise<ProjectSummary[]> {
  assertSignedIn(viewer);
  if (typeof today !== 'string' || !isPlainDate(today)) throw new RuleError('Enter a real date.');
  const ahead = Number.isFinite(days) ? Math.min(Math.max(Math.trunc(days), 0), 366) : 0;

  return summaries()
    .where(
      and(
        eq(projects.status, 'active'),
        isNotNull(projects.dueDate),
        lte(projects.dueDate, addDays(today, ahead)),
      ),
    )
    .orderBy(projects.dueDate, sql`lower(${projects.name})`, projects.id);
}

import { eq } from 'drizzle-orm';
import type { AnyPgColumn } from 'drizzle-orm/pg-core';
import { clients, leads, projects, tasks } from '@/db/schema';
import { leadName } from '@/lib/lead-stages';
import { NotFoundError } from '@/server/result';
import { asId, type Transaction } from '@/server/shared';

// What a comment or a file belongs to: one lead, client, project or task.

export const TARGET_KINDS = ['lead', 'client', 'project', 'task'] as const;
export type TargetKind = (typeof TARGET_KINDS)[number];
export type Target = { kind: TargetKind; id: string };

export type TargetColumns = {
  leadId: string | null;
  clientId: string | null;
  projectId: string | null;
  taskId: string | null;
};

const NONE: TargetColumns = { leadId: null, clientId: null, projectId: null, taskId: null };

/** A target read from a form or an address. Anything else finds nothing. */
export function asTarget(kind: unknown, id: unknown): Target {
  if (typeof kind !== 'string' || !(TARGET_KINDS as readonly string[]).includes(kind)) {
    throw new NotFoundError();
  }
  return { kind: kind as TargetKind, id: asId(String(id)) };
}

/** The one link a row stores for its target; the other three are empty. */
export function targetColumns(target: Target): TargetColumns {
  const id = asId(target.id);
  return { ...NONE, [`${target.kind}Id`]: id };
}

export type ResolvedTarget = {
  /** Where its timeline lines go: the record, and the client it belongs to. */
  timeline: TargetColumns;
  /** For the timeline: a task's title, or the record's name, as they are now. */
  detail: { title: string } | { name: string };
};

/**
 * Checks that the target exists and holds its row until the transaction ends,
 * so it cannot be deleted in the same moment. A task's lines go where the
 * task's own lines go: its project, lead or client, and that client.
 */
export async function resolveTarget(tx: Transaction, target: Target): Promise<ResolvedTarget> {
  const id = asId(target.id);
  switch (target.kind) {
    case 'client': {
      const [row] = await tx
        .select({ name: clients.name })
        .from(clients)
        .where(eq(clients.id, id))
        .for('share');
      if (!row) throw new NotFoundError();
      return { timeline: { ...NONE, clientId: id }, detail: { name: row.name } };
    }
    case 'project': {
      const [row] = await tx
        .select({ name: projects.name, clientId: projects.clientId })
        .from(projects)
        .where(eq(projects.id, id))
        .for('share');
      if (!row) throw new NotFoundError();
      return {
        timeline: { ...NONE, projectId: id, clientId: row.clientId },
        detail: { name: row.name },
      };
    }
    case 'lead': {
      const [row] = await tx
        .select({ company: leads.company, contactName: leads.contactName, clientId: leads.clientId })
        .from(leads)
        .where(eq(leads.id, id))
        .for('share');
      if (!row) throw new NotFoundError();
      return {
        timeline: { ...NONE, leadId: id, clientId: row.clientId },
        detail: { name: leadName(row) },
      };
    }
    case 'task': {
      const [row] = await tx
        .select({
          title: tasks.title,
          projectId: tasks.projectId,
          clientId: tasks.clientId,
          leadId: tasks.leadId,
        })
        .from(tasks)
        .where(eq(tasks.id, id))
        .for('share');
      if (!row) throw new NotFoundError();
      return {
        timeline: {
          taskId: id,
          projectId: row.projectId,
          leadId: row.leadId,
          clientId: await timelineClient(tx, row),
        },
        detail: { title: row.title },
      };
    }
  }
}

/** The client a task's lines also go to: its own, its project's, or its lead's. */
async function timelineClient(
  tx: Transaction,
  task: { projectId: string | null; clientId: string | null; leadId: string | null },
): Promise<string | null> {
  if (task.projectId !== null) {
    const [project] = await tx
      .select({ clientId: projects.clientId })
      .from(projects)
      .where(eq(projects.id, task.projectId));
    return project?.clientId ?? null;
  }
  if (task.leadId !== null) {
    const [lead] = await tx
      .select({ clientId: leads.clientId })
      .from(leads)
      .where(eq(leads.id, task.leadId));
    return lead?.clientId ?? null;
  }
  return task.clientId;
}

/** The link column, of the comments or the files table, for this target's kind. */
export function linkColumn(
  table: Record<keyof TargetColumns, AnyPgColumn>,
  target: Target,
): AnyPgColumn {
  return table[`${target.kind}Id`];
}

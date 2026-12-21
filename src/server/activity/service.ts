import { and, desc, eq, notInArray, sql, type SQL } from 'drizzle-orm';
import { db } from '@/db';
import { activity, clients, leads, projects, user } from '@/db/schema';
import { canSeeMoney } from '@/server/auth/permissions';
import type { Viewer } from '@/server/auth/viewer';
import { asId, assertSignedIn } from '@/server/shared';
import type { ActivityKind } from './record';

// Reading the timeline. Everyone signed in reads it, except the lines about
// invoices and payments: only admins get those. No line carries an amount.

export type ActivityEntry = {
  id: string;
  kind: ActivityKind;
  actorName: string;
  at: Date;
  clientId: string | null;
  /** The client's name as it is now. */
  clientName: string | null;
  projectId: string | null;
  /** The project's name as it is now. */
  projectName: string | null;
  leadId: string | null;
  /** The lead's name as it is now: its company, else its contact. */
  leadName: string | null;
  /** Null once the task has been deleted. */
  taskId: string | null;
  /** On the lines about an invoice, which only admins get. */
  invoiceId: string | null;
  /** Names as they were when it happened. */
  detail: Record<string, string | null>;
};

/** Everything, or what concerns one client, one project or one lead. */
export type ActivityScope =
  | 'all'
  | { clientId: string }
  | { projectId: string }
  | { leadId: string };

/** The lines about money: never read for anyone but an admin. */
export const MONEY_KINDS = [
  'invoice_created',
  'invoice_sent',
  'invoice_voided',
  'payment_recorded',
  'payment_deleted',
] as const satisfies readonly ActivityKind[];

const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 200;

function scopeCondition(scope: ActivityScope): SQL | undefined {
  if (scope === 'all') return undefined;
  if ('clientId' in scope) return eq(activity.clientId, asId(scope.clientId));
  if ('leadId' in scope) return eq(activity.leadId, asId(scope.leadId));
  return eq(activity.projectId, asId(scope.projectId));
}

/** The newest lines first: 50 unless asked otherwise, never more than 200. */
export async function listActivity(
  viewer: Viewer,
  scope: ActivityScope,
  limit: number = DEFAULT_LIMIT,
): Promise<ActivityEntry[]> {
  assertSignedIn(viewer);
  const condition = and(
    scopeCondition(scope),
    canSeeMoney(viewer) ? undefined : notInArray(activity.kind, [...MONEY_KINDS]),
  );
  const wanted = Number.isFinite(limit) ? Math.trunc(limit) : DEFAULT_LIMIT;
  const count = Math.min(Math.max(wanted, 1), MAX_LIMIT);

  return db
    .select({
      id: activity.id,
      kind: activity.kind,
      actorName: user.name,
      at: activity.createdAt,
      clientId: activity.clientId,
      clientName: clients.name,
      projectId: activity.projectId,
      projectName: projects.name,
      leadId: activity.leadId,
      leadName: sql<string | null>`coalesce(${leads.company}, ${leads.contactName})`,
      taskId: activity.taskId,
      invoiceId: activity.invoiceId,
      detail: activity.detail,
    })
    .from(activity)
    .innerJoin(user, eq(user.id, activity.actorId))
    .leftJoin(clients, eq(clients.id, activity.clientId))
    .leftJoin(projects, eq(projects.id, activity.projectId))
    .leftJoin(leads, eq(leads.id, activity.leadId))
    .where(condition)
    .orderBy(desc(activity.createdAt), desc(activity.id))
    .limit(count);
}

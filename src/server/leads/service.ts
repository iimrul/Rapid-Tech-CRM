import { and, arrayContains, desc, eq, ilike, inArray, or, sql, type SQL } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { z } from 'zod';
import { db } from '@/db';
import { activity, clients, leads, tasks, user } from '@/db/schema';
import { isPlainDate } from '@/lib/dates';
import {
  LEAD_STAGE_LABELS,
  OPEN_LEAD_STAGES,
  leadName,
  type LeadSource,
  type LeadStage,
  type OpenLeadStage,
} from '@/lib/lead-stages';
import type { ServiceType } from '@/lib/project-stages';
import { nameOfPerson, recordActivity } from '@/server/activity/record';
import { assertAdmin, canSeeMoney, withoutMoney } from '@/server/auth/permissions';
import type { Viewer } from '@/server/auth/viewer';
import type { ClientStatus } from '@/server/clients/service';
import { insertClient, insertContact } from '@/server/clients/writes';
import { removeStoredFiles, storedFilesUnder } from '@/server/files/service';
import { serviceTypeSchema } from '@/server/projects/schema';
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
import {
  leadListShowSchema,
  leadSchema,
  lostReasonSchema,
  openLeadStageSchema,
  winChoiceSchema,
  type LeadInput,
  type WinChoice,
} from './schema';

// Leads: people and companies that might become clients, moving along the
// pipeline New → Contacted → Proposal sent → Won or Lost. Everyone signed in
// may see, add, edit, move, win and lose them; only admins delete one, and
// only admins see or set its estimated value.

export type { LeadInput, WinChoice } from './schema';
export type { LeadSource, LeadStage, OpenLeadStage } from '@/lib/lead-stages';

export type LeadSummary = {
  id: string;
  contactName: string;
  company: string | null;
  stage: LeadStage;
  services: ServiceType[];
  ownerName: string | null;
  createdAt: Date;
};

export type LeadDetail = LeadSummary & {
  email: string | null;
  phone: string | null;
  source: LeadSource | null;
  notes: string | null;
  /** Why it was lost, while it stands at Lost. */
  lostReason: string | null;
  ownerId: string | null;
  /** The client it was won into, kept when it is reopened. */
  clientId: string | null;
  clientName: string | null;
  clientStatus: ClientStatus | null;
  createdByName: string;
  updatedAt: Date;
  /** Its follow-up tasks that are not done. */
  openTasks: number;
  /** Money: there for an admin, absent for anyone else. */
  estimatedValue?: number | null;
};

export type LeadFilter = {
  search?: string;
  ownerId?: string;
  service?: ServiceType;
  /** `open` (the default) leaves out Won and Lost. */
  show?: 'open' | 'all';
  clientId?: string;
};

const OWNER_MUST_BE_ACTIVE = 'Choose an active team member as owner.';
const CHOOSE_ACTIVE_CLIENT = 'Choose an active client.';
const ONLY_WON_CHANGES_CLIENT = "Only a won lead's client can be changed.";

// Exactly the fields of LeadSummary. The estimated value is not among them:
// no list carries money, for anyone.
const summaryColumns = {
  id: leads.id,
  contactName: leads.contactName,
  company: leads.company,
  stage: leads.stage,
  services: leads.services,
  ownerName: user.name,
  createdAt: leads.createdAt,
};

function summaries() {
  return db.select(summaryColumns).from(leads).leftJoin(user, eq(user.id, leads.ownerId));
}

/**
 * Only admins handle money. An estimated value sent by anyone else, whatever
 * it says (even empty, which would clear it), stops the whole request.
 */
function assertMaySendValue(viewer: Viewer, input: Partial<LeadInput>): void {
  if (input.estimatedValue !== undefined && !canSeeMoney(viewer)) throw new ForbiddenError();
}

/**
 * Holds the lead's row until the transaction ends, so two changes to it never
 * overlap: the second waits and then sees the first's result.
 */
async function lockLead(tx: Transaction, leadId: string) {
  const [current] = await tx
    .select({
      contactName: leads.contactName,
      company: leads.company,
      email: leads.email,
      phone: leads.phone,
      stage: leads.stage,
      ownerId: leads.ownerId,
      clientId: leads.clientId,
    })
    .from(leads)
    .where(eq(leads.id, leadId))
    .for('update');
  if (!current) throw new NotFoundError();
  return current;
}

/** Writes the timeline line of a move from one stage to another. */
async function recordStageChange(
  tx: Transaction,
  viewer: Viewer,
  lead: { id: string; clientId: string | null },
  from: LeadStage,
  to: LeadStage,
): Promise<void> {
  await recordActivity(tx, {
    kind: 'lead_stage_changed',
    actorId: viewer.id,
    leadId: lead.id,
    clientId: lead.clientId,
    detail: { from: LEAD_STAGE_LABELS[from], to: LEAD_STAGE_LABELS[to] },
  });
}

function assertTimeZone(timeZone: string): void {
  try {
    new Intl.DateTimeFormat('en', { timeZone });
  } catch {
    throw new RuleError('Choose a real time zone.');
  }
}

/**
 * Leads by stage (New first, Lost last), the newest first within a stage.
 * Leaves out Won and Lost unless all are asked for.
 */
export async function listLeads(viewer: Viewer, filter: LeadFilter = {}): Promise<LeadSummary[]> {
  assertSignedIn(viewer);
  const show = leadListShowSchema.parse(filter.show ?? 'open');
  const search = cleanSearch(filter.search);

  const conditions: (SQL | undefined)[] = [];
  if (show === 'open') conditions.push(inArray(leads.stage, [...OPEN_LEAD_STAGES]));
  if (filter.ownerId !== undefined) conditions.push(eq(leads.ownerId, String(filter.ownerId)));
  if (filter.service !== undefined) {
    conditions.push(arrayContains(leads.services, [serviceTypeSchema.parse(filter.service)]));
  }
  if (filter.clientId !== undefined) conditions.push(eq(leads.clientId, asId(filter.clientId)));
  if (search !== '') {
    const pattern = `%${asPlainText(search)}%`;
    conditions.push(or(ilike(leads.contactName, pattern), ilike(leads.company, pattern)));
  }

  return summaries()
    .where(and(...conditions))
    .orderBy(leads.stage, desc(leads.createdAt), desc(leads.id));
}

/** One lead. The estimated value is there for admins only. */
export async function getLead(viewer: Viewer, id: string): Promise<LeadDetail> {
  assertSignedIn(viewer);
  const leadId = asId(id);
  const creator = alias(user, 'creator');

  const [lead] = await db
    .select({
      ...summaryColumns,
      email: leads.email,
      phone: leads.phone,
      source: leads.source,
      notes: leads.notes,
      lostReason: leads.lostReason,
      ownerId: leads.ownerId,
      clientId: leads.clientId,
      clientName: clients.name,
      clientStatus: clients.status,
      createdByName: creator.name,
      updatedAt: leads.updatedAt,
      openTasks: sql<number>`(select count(*)::int from ${tasks} where ${tasks.leadId} = ${leads.id} and ${tasks.status} <> 'done')`,
      estimatedValue: leads.estimatedValue,
    })
    .from(leads)
    .leftJoin(user, eq(user.id, leads.ownerId))
    .innerJoin(creator, eq(creator.id, leads.createdById))
    .leftJoin(clients, eq(clients.id, leads.clientId))
    .where(eq(leads.id, leadId));
  if (!lead) throw new NotFoundError();

  return withoutMoney(viewer, lead, ['estimatedValue']);
}

/** A new lead starts at New. */
export async function createLead(viewer: Viewer, input: LeadInput): Promise<{ id: string }> {
  assertSignedIn(viewer);
  assertMaySendValue(viewer, input);
  const lead = leadSchema.parse(input);

  return db.transaction(async (tx) => {
    if (lead.ownerId) await assertActivePerson(tx, lead.ownerId, OWNER_MUST_BE_ACTIVE);

    const [created] = await tx
      .insert(leads)
      .values({ ...lead, services: lead.services ?? [], stage: 'new', createdById: viewer.id })
      .returning({ id: leads.id });

    await recordActivity(tx, {
      kind: 'lead_created',
      actorId: viewer.id,
      leadId: created.id,
      detail: { name: leadName({ company: lead.company ?? null, contactName: lead.contactName }) },
    });
    return created;
  });
}

/** Changes what is given, clears what is given empty, and leaves the rest. */
export async function updateLead(
  viewer: Viewer,
  id: string,
  input: Partial<LeadInput>,
): Promise<void> {
  assertSignedIn(viewer);
  assertMaySendValue(viewer, input);
  const leadId = asId(id);
  // Only what is given is changed; a contact's name, when given, must still be a name.
  const changes = leadSchema.partial().parse(input);

  await db.transaction(async (tx) => {
    const current = await lockLead(tx, leadId);

    // Someone who was deactivated after becoming owner may stay; only a newly
    // chosen owner has to be active.
    if (changes.ownerId !== undefined && changes.ownerId !== current.ownerId) {
      if (changes.ownerId) await assertActivePerson(tx, changes.ownerId, OWNER_MUST_BE_ACTIVE);
      await recordActivity(tx, {
        kind: 'lead_owner_changed',
        actorId: viewer.id,
        leadId,
        clientId: current.clientId,
        detail: {
          from: await nameOfPerson(tx, current.ownerId),
          to: await nameOfPerson(tx, changes.ownerId),
        },
      });
    }

    await tx
      .update(leads)
      .set({ ...changes, updatedAt: new Date() })
      .where(eq(leads.id, leadId));
  });
}

/**
 * Moves the lead to New, Contacted or Proposal sent. A Won or Lost lead moved
 * back is reopened: it keeps its client, and a lost reason no longer applies.
 */
export async function setLeadStage(
  viewer: Viewer,
  id: string,
  stage: OpenLeadStage,
): Promise<void> {
  assertSignedIn(viewer);
  const leadId = asId(id);
  const next = openLeadStageSchema.parse(stage);

  await db.transaction(async (tx) => {
    const current = await lockLead(tx, leadId);
    // Already there (a second click, or a colleague got there first): nothing to do.
    if (current.stage === next) return;

    await tx
      .update(leads)
      .set({ stage: next, lostReason: null, updatedAt: new Date() })
      .where(eq(leads.id, leadId));
    const lead = { id: leadId, clientId: current.clientId };
    await recordStageChange(tx, viewer, lead, current.stage, next);
  });
}

/** Marks the lead Lost, with why. On a lead already Lost it only changes the reason. */
export async function markLeadLost(viewer: Viewer, id: string, reason: string): Promise<void> {
  assertSignedIn(viewer);
  const leadId = asId(id);
  const { reason: why } = z.object({ reason: lostReasonSchema }).parse({ reason });

  await db.transaction(async (tx) => {
    const current = await lockLead(tx, leadId);
    await tx
      .update(leads)
      .set({ stage: 'lost', lostReason: why, updatedAt: new Date() })
      .where(eq(leads.id, leadId));
    if (current.stage !== 'lost') {
      const lead = { id: leadId, clientId: current.clientId };
      await recordStageChange(tx, viewer, lead, current.stage, 'lost');
    }
  });
}

/**
 * Marks the lead Won, linked to the client it became, and says which client
 * that is. A lead that has a client already (one won before and reopened) is
 * won into that client again, whatever was chosen. A lead already Won (a
 * second click, or a colleague got there first) is left as it is.
 */
export async function winLead(
  viewer: Viewer,
  id: string,
  choice: WinChoice,
): Promise<{ clientId: string }> {
  assertSignedIn(viewer);
  const leadId = asId(id);

  return db.transaction(async (tx) => {
    const lead = await lockLead(tx, leadId);
    if (lead.stage === 'won') {
      if (lead.clientId) return { clientId: lead.clientId };
      // Its client was deleted since: it can be won again once it is reopened.
      throw new RuleError('This lead is already won.');
    }

    const clientId = lead.clientId ?? (await clientWonInto(tx, viewer, lead, choice));

    await tx
      .update(leads)
      .set({ stage: 'won', clientId, lostReason: null, updatedAt: new Date() })
      .where(eq(leads.id, leadId));
    await recordStageChange(tx, viewer, { id: leadId, clientId }, lead.stage, 'won');
    return { clientId };
  });
}

/**
 * Links a Won lead to another client: a new one made as when winning, or an
 * active one chosen. The lead's lines that carry its old client move with it,
 * and one line says what changed. Choosing the client it has changes nothing.
 * The old client stays; an admin may delete it.
 */
export async function changeLeadClient(
  viewer: Viewer,
  id: string,
  choice: WinChoice,
): Promise<{ clientId: string }> {
  assertSignedIn(viewer);
  const leadId = asId(id);

  return db.transaction(async (tx) => {
    const lead = await lockLead(tx, leadId);
    if (lead.stage !== 'won') throw new RuleError(ONLY_WON_CHANGES_CLIENT);
    const from = lead.clientId;
    if (from && choice.client === 'existing' && choice.clientId === from) return { clientId: from };

    const clientId = await clientWonInto(tx, viewer, lead, choice);
    if (clientId === from) return { clientId };

    const named = await tx
      .select({ id: clients.id, name: clients.name })
      .from(clients)
      .where(inArray(clients.id, from ? [from, clientId] : [clientId]));
    const nameOf = (clientIdOrNull: string | null) =>
      named.find((client) => client.id === clientIdOrNull)?.name ?? null;

    await tx.update(leads).set({ clientId, updatedAt: new Date() }).where(eq(leads.id, leadId));
    if (from) {
      await tx
        .update(activity)
        .set({ clientId })
        .where(and(eq(activity.leadId, leadId), eq(activity.clientId, from)));
    }
    await recordActivity(tx, {
      kind: 'lead_client_changed',
      actorId: viewer.id,
      leadId,
      clientId,
      detail: { from: nameOf(from), to: nameOf(clientId) },
    });
    return { clientId };
  });
}

/** The client a lead that has none is won into: a new one, or an active one chosen. */
async function clientWonInto(
  tx: Transaction,
  viewer: Viewer,
  lead: { contactName: string; email: string | null; phone: string | null; ownerId: string | null },
  choice: WinChoice,
): Promise<string> {
  const chosen = winChoiceSchema.parse(choice);

  if (chosen.client === 'new') {
    const { id } = await insertClient(tx, viewer, {
      name: chosen.name,
      // The lead's owner looks after the client too, while still on the team.
      ownerId: await activeOrNobody(tx, lead.ownerId),
      firstContact: { name: chosen.contactName, email: chosen.email, phone: chosen.phone },
    });
    return id;
  }

  const clientId = asChosenId(chosen.clientId, CHOOSE_ACTIVE_CLIENT);
  // Held until the win is saved, so the client cannot be set inactive or deleted meanwhile.
  const [client] = await tx
    .select({ status: clients.status })
    .from(clients)
    .where(eq(clients.id, clientId))
    .for('update');
  if (client?.status !== 'active') throw new RuleError(CHOOSE_ACTIVE_CLIENT);

  if (chosen.addContact) {
    await insertContact(tx, clientId, {
      name: lead.contactName,
      email: lead.email,
      phone: lead.phone,
    });
  }
  return clientId;
}

/** The person, while they are active; else nobody. */
async function activeOrNobody(tx: Transaction, personId: string | null): Promise<string | null> {
  if (!personId) return null;
  const [person] = await tx
    .select({ id: user.id })
    .from(user)
    .where(and(eq(user.id, personId), eq(user.active, true)));
  return person ? person.id : null;
}

/** Removes the lead with its tasks and its timeline lines, for good. Admins only. */
export async function deleteLead(viewer: Viewer, id: string): Promise<void> {
  assertSignedIn(viewer);
  assertAdmin(viewer);
  const leadId = asId(id);

  const stored = await db.transaction(async (tx) => {
    // Held, so a file or a follow-up being added at this moment is found or refused.
    await lockLead(tx, leadId);
    // Its files and its follow-ups' files go with it: their bytes are removed below.
    const under = await storedFilesUnder(tx, { leadId });
    await tx.delete(leads).where(eq(leads.id, leadId));
    return under;
  });
  await removeStoredFiles(stored);
}

/** How many leads stand at each open stage. */
export async function countOpenLeadsByStage(
  viewer: Viewer,
): Promise<Record<OpenLeadStage, number>> {
  assertSignedIn(viewer);
  const rows = await db
    .select({ stage: leads.stage, count: sql<number>`count(*)::int` })
    .from(leads)
    .where(inArray(leads.stage, [...OPEN_LEAD_STAGES]))
    .groupBy(leads.stage);

  const counts: Record<OpenLeadStage, number> = { new: 0, contacted: 0, proposal_sent: 0 };
  for (const row of rows) counts[row.stage as OpenLeadStage] = row.count;
  return counts;
}

/**
 * Every lead added on or after the day `since`, the day counted in the given
 * time zone (the business's), the newest first. Won and Lost ones too.
 */
export async function listLeadsAddedSince(
  viewer: Viewer,
  since: string,
  timeZone: string,
): Promise<LeadSummary[]> {
  assertSignedIn(viewer);
  if (typeof since !== 'string' || !isPlainDate(since)) throw new RuleError('Enter a real date.');
  assertTimeZone(timeZone);

  return summaries()
    .where(sql`(${leads.createdAt} at time zone ${timeZone})::date >= ${since}::date`)
    .orderBy(desc(leads.createdAt), desc(leads.id));
}

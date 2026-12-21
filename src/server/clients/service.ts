import {
  and,
  count,
  desc,
  eq,
  exists,
  ilike,
  inArray,
  isNotNull,
  ne,
  or,
  sql,
  type SQL,
} from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { db } from '@/db';
import { activity, clients, contacts, invoices, projects, tasks, user } from '@/db/schema';
import { nameOfPerson, recordActivity } from '@/server/activity/record';
import { assertAdmin } from '@/server/auth/permissions';
import type { Viewer } from '@/server/auth/viewer';
import { removeStoredFiles, storedFilesUnder } from '@/server/files/service';
import { NotFoundError, RuleError } from '@/server/result';
import {
  asId,
  asPlainText,
  assertActivePerson,
  assertSignedIn,
  cleanSearch,
  type Transaction,
} from '@/server/shared';
import {
  clientListStatusSchema,
  clientSchema,
  clientStatusSchema,
  contactSchema,
  newClientSchema,
  type ClientInput,
  type ContactInput,
  type NewClientInput,
} from './schema';
import { insertClient, insertContact } from './writes';

// Clients and the people we talk to at each one. Everyone signed in may see
// and edit them; only admins may delete a client.

export type { ClientInput, ContactInput } from './schema';

export type ClientStatus = 'active' | 'inactive';

export type Contact = {
  id: string;
  clientId: string;
  name: string;
  jobTitle: string | null;
  email: string | null;
  phone: string | null;
  mobile: string | null;
  isPrimary: boolean;
};

export type ClientSummary = {
  id: string;
  name: string;
  industry: string | null;
  status: ClientStatus;
  ownerName: string | null;
  primaryContactName: string | null;
};

export type ClientDetail = {
  id: string;
  name: string;
  industry: string | null;
  website: string | null;
  address: string | null;
  status: ClientStatus;
  ownerId: string | null;
  ownerName: string | null;
  notes: string | null;
  createdAt: Date;
  updatedAt: Date;
  contacts: Contact[];
};

const OWNER_MUST_BE_ACTIVE = 'Choose an active team member as owner.';
const CLIENT_HAS_PROJECTS =
  'This client has projects, so it cannot be deleted. Set it to Inactive instead.';
const CLIENT_HAS_INVOICES =
  'This client has invoices, so it cannot be deleted. Set it to Inactive instead.';

// Exactly the fields of Contact.
const contactColumns = {
  id: contacts.id,
  clientId: contacts.clientId,
  name: contacts.name,
  jobTitle: contacts.jobTitle,
  email: contacts.email,
  phone: contacts.phone,
  mobile: contacts.mobile,
  isPrimary: contacts.isPrimary,
};

/**
 * Holds the client's row until the transaction ends, so two changes to its
 * contacts never overlap: the second waits and then sees the first's result.
 */
async function lockClient(tx: Transaction, clientId: string): Promise<void> {
  const [row] = await tx
    .select({ id: clients.id })
    .from(clients)
    .where(eq(clients.id, clientId))
    .for('update');
  if (!row) throw new NotFoundError();
}

/** Clients ordered by name. Shows active ones unless asked otherwise. */
export async function listClients(
  viewer: Viewer,
  filter: { search?: string; status?: ClientStatus | 'all' } = {},
): Promise<ClientSummary[]> {
  assertSignedIn(viewer);
  const status = clientListStatusSchema.parse(filter.status ?? 'active');
  const search = cleanSearch(filter.search);

  const conditions: (SQL | undefined)[] = [];
  if (status !== 'all') conditions.push(eq(clients.status, status));
  if (search !== '') {
    const pattern = `%${asPlainText(search)}%`;
    conditions.push(
      or(
        ilike(clients.name, pattern),
        exists(
          db
            .select({ one: sql`1` })
            .from(contacts)
            .where(and(eq(contacts.clientId, clients.id), ilike(contacts.name, pattern))),
        ),
      ),
    );
  }

  const mainContact = alias(contacts, 'main_contact');
  return db
    .select({
      id: clients.id,
      name: clients.name,
      industry: clients.industry,
      status: clients.status,
      ownerName: user.name,
      primaryContactName: mainContact.name,
    })
    .from(clients)
    .leftJoin(user, eq(user.id, clients.ownerId))
    .leftJoin(
      mainContact,
      and(eq(mainContact.clientId, clients.id), eq(mainContact.isPrimary, true)),
    )
    .where(and(...conditions))
    .orderBy(sql`lower(${clients.name})`, clients.id);
}

/** One client with its contacts, the main contact first. */
export async function getClient(viewer: Viewer, id: string): Promise<ClientDetail> {
  assertSignedIn(viewer);
  const clientId = asId(id);

  const [client] = await db
    .select({
      id: clients.id,
      name: clients.name,
      industry: clients.industry,
      website: clients.website,
      address: clients.address,
      status: clients.status,
      ownerId: clients.ownerId,
      ownerName: user.name,
      notes: clients.notes,
      createdAt: clients.createdAt,
      updatedAt: clients.updatedAt,
    })
    .from(clients)
    .leftJoin(user, eq(user.id, clients.ownerId))
    .where(eq(clients.id, clientId));
  if (!client) throw new NotFoundError();

  const people = await db
    .select(contactColumns)
    .from(contacts)
    .where(eq(contacts.clientId, clientId))
    .orderBy(desc(contacts.isPrimary), contacts.createdAt, contacts.id);

  return { ...client, contacts: people };
}

/**
 * How much is open for a client: its projects that are active or on hold, and
 * the tasks not done yet that are linked to it or to one of its projects.
 */
export async function getClientCounts(
  viewer: Viewer,
  id: string,
): Promise<{ openProjects: number; openTasks: number }> {
  assertSignedIn(viewer);
  const clientId = asId(id);

  const [client] = await db.select({ id: clients.id }).from(clients).where(eq(clients.id, clientId));
  if (!client) throw new NotFoundError();

  const [[openProjects], [openTasks]] = await Promise.all([
    db
      .select({ n: count() })
      .from(projects)
      .where(and(eq(projects.clientId, clientId), inArray(projects.status, ['active', 'on_hold']))),
    db
      .select({ n: count() })
      .from(tasks)
      .leftJoin(projects, eq(projects.id, tasks.projectId))
      .where(
        and(
          ne(tasks.status, 'done'),
          or(eq(tasks.clientId, clientId), eq(projects.clientId, clientId)),
        ),
      ),
  ]);
  return { openProjects: openProjects.n, openTasks: openTasks.n };
}

export async function createClient(viewer: Viewer, input: NewClientInput): Promise<{ id: string }> {
  assertSignedIn(viewer);
  const client = newClientSchema.parse(input);

  return db.transaction(async (tx) => {
    if (client.ownerId) await assertActivePerson(tx, client.ownerId, OWNER_MUST_BE_ACTIVE);
    return insertClient(tx, viewer, client);
  });
}

/** Changes what is given, clears what is given empty, and leaves the rest. */
export async function updateClient(
  viewer: Viewer,
  id: string,
  input: Partial<ClientInput>,
): Promise<void> {
  assertSignedIn(viewer);
  const clientId = asId(id);
  // Only what is given is changed; a name, when given, must still be a name.
  const changes = clientSchema.partial().parse(input);

  await db.transaction(async (tx) => {
    const [current] = await tx
      .select({ ownerId: clients.ownerId })
      .from(clients)
      .where(eq(clients.id, clientId))
      .for('update');
    if (!current) throw new NotFoundError();

    // Someone who was deactivated after becoming owner may stay; only a newly
    // chosen owner has to be active.
    if (changes.ownerId && changes.ownerId !== current.ownerId) {
      await assertActivePerson(tx, changes.ownerId, OWNER_MUST_BE_ACTIVE);
    }

    await tx
      .update(clients)
      .set({ ...changes, updatedAt: new Date() })
      .where(eq(clients.id, clientId));

    // The timeline notes a new owner, and only a real change of owner.
    if (changes.ownerId !== undefined && changes.ownerId !== current.ownerId) {
      await recordActivity(tx, {
        kind: 'client_owner_changed',
        actorId: viewer.id,
        clientId,
        detail: {
          from: await nameOfPerson(tx, current.ownerId),
          to: await nameOfPerson(tx, changes.ownerId),
        },
      });
    }
  });
}

export async function setClientStatus(
  viewer: Viewer,
  id: string,
  status: ClientStatus,
): Promise<void> {
  assertSignedIn(viewer);
  const clientId = asId(id);
  const next = clientStatusSchema.parse(status);

  const updated = await db
    .update(clients)
    .set({ status: next, updatedAt: new Date() })
    .where(eq(clients.id, clientId))
    .returning({ id: clients.id });
  if (updated.length === 0) throw new NotFoundError();
}

/**
 * Removes the client for good, with its contacts, the tasks linked straight
 * to it and its timeline lines. Admins only, and never a client that has
 * projects: that one is set to Inactive instead.
 */
export async function deleteClient(viewer: Viewer, id: string): Promise<void> {
  assertSignedIn(viewer);
  assertAdmin(viewer);
  const clientId = asId(id);

  const stored = await db.transaction(async (tx) => {
    // Holding the row makes a project that is being added at this very moment
    // either finish first (and be found below) or wait and find no client.
    await lockClient(tx, clientId);

    const [project] = await tx
      .select({ id: projects.id })
      .from(projects)
      .where(eq(projects.clientId, clientId))
      .limit(1);
    if (project) throw new RuleError(CLIENT_HAS_PROJECTS);

    // Its invoices must stay: they are the business's records of money.
    const [invoice] = await tx
      .select({ id: invoices.id })
      .from(invoices)
      .where(eq(invoices.clientId, clientId))
      .limit(1);
    if (invoice) throw new RuleError(CLIENT_HAS_INVOICES);

    // A lead won into this client outlives it: the lines about the lead and its
    // follow-ups stay on the lead's timeline instead of going with the client.
    await tx
      .update(activity)
      .set({ clientId: null })
      .where(and(eq(activity.clientId, clientId), isNotNull(activity.leadId)));
    // Its files and its tasks' files go with it: their bytes are removed below.
    const under = await storedFilesUnder(tx, { clientId });
    await tx.delete(clients).where(eq(clients.id, clientId));
    return under;
  });
  await removeStoredFiles(stored);
}

/** Adds a contact. A client's first contact becomes its main contact. */
export async function addContact(
  viewer: Viewer,
  clientId: string,
  input: ContactInput,
): Promise<{ id: string }> {
  assertSignedIn(viewer);
  const id = asId(clientId);
  const contact = contactSchema.parse(input);

  return db.transaction(async (tx) => {
    await lockClient(tx, id);
    return insertContact(tx, id, contact);
  });
}

/** Changes what is given, clears what is given empty, and leaves the rest. */
export async function updateContact(
  viewer: Viewer,
  contactId: string,
  input: ContactInput,
): Promise<void> {
  assertSignedIn(viewer);
  const id = asId(contactId);
  const changes = contactSchema.parse(input);

  const updated = await db
    .update(contacts)
    .set({ ...changes, updatedAt: new Date() })
    .where(eq(contacts.id, id))
    .returning({ id: contacts.id });
  if (updated.length === 0) throw new NotFoundError();
}

async function clientOfContact(contactId: string): Promise<string> {
  const [contact] = await db
    .select({ clientId: contacts.clientId })
    .from(contacts)
    .where(eq(contacts.id, contactId));
  if (!contact) throw new NotFoundError();
  return contact.clientId;
}

/** Moves the "main contact" mark to this contact. */
export async function makePrimaryContact(viewer: Viewer, contactId: string): Promise<void> {
  assertSignedIn(viewer);
  const id = asId(contactId);
  const clientId = await clientOfContact(id);

  await db.transaction(async (tx) => {
    await lockClient(tx, clientId);

    // Take the mark off first: the database allows one main contact at a time.
    await tx
      .update(contacts)
      .set({ isPrimary: false, updatedAt: new Date() })
      .where(and(eq(contacts.clientId, clientId), eq(contacts.isPrimary, true)));

    const moved = await tx
      .update(contacts)
      .set({ isPrimary: true, updatedAt: new Date() })
      .where(eq(contacts.id, id))
      .returning({ id: contacts.id });
    // Removed in the meantime: undo, so the previous main contact keeps the mark.
    if (moved.length === 0) throw new NotFoundError();
  });
}

/** Removes a contact. If it was the main one, the oldest remaining contact takes over. */
export async function removeContact(viewer: Viewer, contactId: string): Promise<void> {
  assertSignedIn(viewer);
  const id = asId(contactId);
  const clientId = await clientOfContact(id);

  await db.transaction(async (tx) => {
    await lockClient(tx, clientId);

    const [removed] = await tx
      .delete(contacts)
      .where(eq(contacts.id, id))
      .returning({ isPrimary: contacts.isPrimary });
    if (!removed) throw new NotFoundError();
    if (!removed.isPrimary) return;

    const [oldest] = await tx
      .select({ id: contacts.id })
      .from(contacts)
      .where(eq(contacts.clientId, clientId))
      .orderBy(contacts.createdAt, contacts.id)
      .limit(1);
    if (oldest) {
      await tx
        .update(contacts)
        .set({ isPrimary: true, updatedAt: new Date() })
        .where(eq(contacts.id, oldest.id));
    }
  });
}

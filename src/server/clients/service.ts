import { and, desc, eq, exists, ilike, or, sql, type SQL } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { db } from '@/db';
import { clients, contacts, user } from '@/db/schema';
import { assertAdmin } from '@/server/auth/permissions';
import type { Viewer } from '@/server/auth/viewer';
import { ForbiddenError, NotFoundError, RuleError } from '@/server/result';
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

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

const OWNER_MUST_BE_ACTIVE = 'Choose an active team member as owner.';
const MAX_SEARCH_LENGTH = 200;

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

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Ids come from addresses and forms. Anything that is not an id finds nothing. */
function asId(value: string): string {
  if (typeof value !== 'string' || !UUID.test(value)) throw new NotFoundError();
  return value.toLowerCase();
}

function assertSignedIn(viewer: Viewer): void {
  if (!viewer) throw new ForbiddenError();
}

/** Makes `%`, `_` and `\` in a search mean themselves. */
function asPlainText(search: string): string {
  return search.replace(/[\\%_]/g, '\\$&');
}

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

async function assertActivePerson(tx: Transaction, personId: string): Promise<void> {
  const [row] = await tx
    .select({ id: user.id })
    .from(user)
    .where(and(eq(user.id, personId), eq(user.active, true)));
  if (!row) throw new RuleError(OWNER_MUST_BE_ACTIVE);
}

/** Clients ordered by name. Shows active ones unless asked otherwise. */
export async function listClients(
  viewer: Viewer,
  filter: { search?: string; status?: ClientStatus | 'all' } = {},
): Promise<ClientSummary[]> {
  assertSignedIn(viewer);
  const status = clientListStatusSchema.parse(filter.status ?? 'active');
  const search = (filter.search ?? '').trim().slice(0, MAX_SEARCH_LENGTH);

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

export async function createClient(viewer: Viewer, input: NewClientInput): Promise<{ id: string }> {
  assertSignedIn(viewer);
  const { firstContact, ...client } = newClientSchema.parse(input);

  return db.transaction(async (tx) => {
    if (client.ownerId) await assertActivePerson(tx, client.ownerId);

    const [created] = await tx
      .insert(clients)
      .values({ ...client, createdById: viewer.id })
      .returning({ id: clients.id });

    if (firstContact) {
      await tx.insert(contacts).values({ ...firstContact, clientId: created.id, isPrimary: true });
    }
    return created;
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
      await assertActivePerson(tx, changes.ownerId);
    }

    await tx
      .update(clients)
      .set({ ...changes, updatedAt: new Date() })
      .where(eq(clients.id, clientId));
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

/** Removes the client and its contacts for good. Admins only. */
export async function deleteClient(viewer: Viewer, id: string): Promise<void> {
  assertAdmin(viewer);
  const clientId = asId(id);

  const removed = await db
    .delete(clients)
    .where(eq(clients.id, clientId))
    .returning({ id: clients.id });
  if (removed.length === 0) throw new NotFoundError();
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

    const [main] = await tx
      .select({ id: contacts.id })
      .from(contacts)
      .where(and(eq(contacts.clientId, id), eq(contacts.isPrimary, true)));

    const [created] = await tx
      .insert(contacts)
      .values({ ...contact, clientId: id, isPrimary: !main })
      .returning({ id: contacts.id });
    return created;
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

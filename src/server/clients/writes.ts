import type { z } from 'zod';
import { and, eq } from 'drizzle-orm';
import { clients, contacts } from '@/db/schema';
import { recordActivity } from '@/server/activity/record';
import type { Viewer } from '@/server/auth/viewer';
import type { Transaction } from '@/server/shared';
import type { contactSchema, newClientSchema } from './schema';

// Adding a client or a contact inside a transaction someone else opened: the
// client screens' own, or winning a lead (which adds the client and links the
// lead in one go). What is given has been checked by the schemas already, and
// the owner by the caller (who decides what an inactive owner means).

/** A client with its first contact, as the new-client schema gives it. */
export type NewClientValues = z.output<typeof newClientSchema>;
export type ContactValues = z.output<typeof contactSchema>;

/**
 * Adds the client, and its first contact as its main contact when one is
 * given, and writes its timeline line.
 */
export async function insertClient(
  tx: Transaction,
  viewer: Viewer,
  input: NewClientValues,
): Promise<{ id: string }> {
  const { firstContact, ...client } = input;

  const [created] = await tx
    .insert(clients)
    .values({ ...client, createdById: viewer.id })
    .returning({ id: clients.id });

  if (firstContact) {
    await tx.insert(contacts).values({ ...firstContact, clientId: created.id, isPrimary: true });
  }
  await recordActivity(tx, {
    kind: 'client_created',
    actorId: viewer.id,
    clientId: created.id,
    detail: { name: client.name },
  });
  return created;
}

/**
 * Adds a contact to a client whose row the caller holds. A client's first
 * contact becomes its main contact.
 */
export async function insertContact(
  tx: Transaction,
  clientId: string,
  contact: ContactValues,
): Promise<{ id: string }> {
  const [main] = await tx
    .select({ id: contacts.id })
    .from(contacts)
    .where(and(eq(contacts.clientId, clientId), eq(contacts.isPrimary, true)));

  const [created] = await tx
    .insert(contacts)
    .values({ ...contact, clientId, isPrimary: !main })
    .returning({ id: contacts.id });
  return created;
}

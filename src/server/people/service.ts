import { and, eq, sql } from 'drizzle-orm';
import { db } from '@/db';
import { user } from '@/db/schema';
import { assertAdmin } from '@/server/auth/permissions';
import { signInThrottle } from '@/server/auth/throttle';
import type { Role, Viewer } from '@/server/auth/viewer';
import { ForbiddenError, NotFoundError, RuleError } from '@/server/result';
import { createAccount, endSessions, normalizeEmail, setPassword } from './accounts';
import { addPersonSchema, roleSchema, temporaryPasswordSchema } from './schema';

// The team: who has an account, their role, and whether they may sign in.
// Accounts are never deleted, only deactivated, so a person's name stays on
// everything they worked on.

export type Person = {
  id: string;
  name: string;
  email: string;
  role: Role;
  active: boolean;
  mustChangePassword: boolean;
  createdAt: Date;
};

const LAST_ADMIN = 'There must be at least one active admin.';

// Exactly the fields of Person: nothing else about an account leaves this file.
const personColumns = {
  id: user.id,
  name: user.name,
  email: user.email,
  role: user.role,
  active: user.active,
  mustChangePassword: user.mustChangePassword,
  createdAt: user.createdAt,
};

type PersonRow = Omit<Person, 'role'> & { role: string };

function toPerson(row: PersonRow): Person {
  return { ...row, role: row.role === 'admin' ? 'admin' : 'member' };
}

/** Everyone, ordered by name. Any signed-in person may see who is on the team. */
export async function listPeople(viewer: Viewer): Promise<Person[]> {
  if (!viewer) throw new ForbiddenError();
  const rows = await db
    .select(personColumns)
    .from(user)
    .orderBy(sql`lower(${user.name})`, user.id);
  return rows.map(toPerson);
}

export async function addPerson(
  viewer: Viewer,
  input: { name: string; email: string; role: Role; temporaryPassword: string },
): Promise<Person> {
  assertAdmin(viewer);
  const { name, email, role, temporaryPassword } = addPersonSchema.parse(input);

  const { id } = await createAccount({
    name,
    email,
    role,
    password: temporaryPassword,
    mustChangePassword: true,
  });

  const [row] = await db.select(personColumns).from(user).where(eq(user.id, id));
  return toPerson(row);
}

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

/**
 * Locks every active admin's row until the transaction ends and returns their
 * ids. Anything that could shrink the set of active admins does this first,
 * so two such changes can never overlap: the second waits for the first and
 * then sees its result. (Always in the same order, so two cannot deadlock.)
 */
async function lockActiveAdmins(tx: Transaction): Promise<string[]> {
  const rows = await tx
    .select({ id: user.id })
    .from(user)
    .where(and(eq(user.role, 'admin'), eq(user.active, true)))
    .orderBy(user.id)
    .for('update');
  return rows.map((row) => row.id);
}

/** Changes a person's role or active flag, keeping at least one active admin. */
async function changePerson(
  viewer: Viewer,
  personId: string,
  change: { role?: Role; active?: boolean },
): Promise<void> {
  await db.transaction(async (tx) => {
    const adminIds = await lockActiveAdmins(tx);

    // The page this came from may be old: whoever is acting must be an active
    // admin now, not only when their page was drawn.
    if (!adminIds.includes(viewer.id)) throw new ForbiddenError();

    const [target] = await tx
      .select({ role: user.role, active: user.active })
      .from(user)
      .where(eq(user.id, personId));
    if (!target) throw new NotFoundError();

    const isActiveAdmin = target.role === 'admin' && target.active;
    const willBeActiveAdmin =
      (change.role ?? target.role) === 'admin' && (change.active ?? target.active);
    if (isActiveAdmin && !willBeActiveAdmin && adminIds.length === 1) {
      throw new RuleError(LAST_ADMIN);
    }

    await tx
      .update(user)
      .set({ ...change, updatedAt: new Date() })
      .where(eq(user.id, personId));
  });
}

export async function changeRole(viewer: Viewer, personId: string, role: Role): Promise<void> {
  assertAdmin(viewer);
  await changePerson(viewer, personId, { role: roleSchema.parse(role) });
}

/** Stops the person signing in and signs them out everywhere, at once. */
export async function deactivatePerson(viewer: Viewer, personId: string): Promise<void> {
  assertAdmin(viewer);
  await changePerson(viewer, personId, { active: false });
  await endSessions(personId);
}

export async function reactivatePerson(viewer: Viewer, personId: string): Promise<void> {
  assertAdmin(viewer);
  const updated = await db
    .update(user)
    .set({ active: true, updatedAt: new Date() })
    .where(eq(user.id, personId))
    .returning({ id: user.id });
  if (updated.length === 0) throw new NotFoundError();
}

/** Gives the person a temporary password, which they must change when they next sign in. */
export async function resetPassword(
  viewer: Viewer,
  personId: string,
  temporaryPassword: string,
): Promise<void> {
  assertAdmin(viewer);
  const password = temporaryPasswordSchema.parse(temporaryPassword);
  await setPassword(personId, password, { mustChangePassword: true });
  await endSessions(personId);
  // A pause on signing in, after too many wrong passwords, ends with the old
  // password: the temporary one works at once.
  const [person] = await db.select({ email: user.email }).from(user).where(eq(user.id, personId));
  if (person) signInThrottle.forget(normalizeEmail(person.email));
}

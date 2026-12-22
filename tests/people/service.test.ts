import { beforeEach, expect, it } from 'vitest';
import { ZodError } from 'zod';
import { pool } from '@/db';
import { auth } from '@/server/auth/auth';
import { signInThrottle } from '@/server/auth/throttle';
import type { Role, Viewer } from '@/server/auth/viewer';
import { createAccount } from '@/server/people/accounts';
import {
  addPerson,
  changeRole,
  deactivatePerson,
  listPeople,
  reactivatePerson,
  resetPassword,
} from '@/server/people/service';
import { ForbiddenError, NotFoundError } from '@/server/result';
import { resetDb } from '../helpers/db';

let admin: Viewer;
let member: Viewer;

const signIn = (email: string, password: string) =>
  auth.api.signInEmail({ body: { email, password } });

const asViewer = async (role: Role, email: string): Promise<Viewer> => {
  const { id } = await createAccount({
    name: email,
    email,
    role,
    password: 'seed-pass-123',
    mustChangePassword: false,
  });
  return { id, name: email, email, role, mustChangePassword: false };
};

beforeEach(async () => {
  await resetDb();
  admin = await asViewer('admin', 'boss@example.test');
  member = await asViewer('member', 'staff@example.test');
});

const newPerson = {
  name: 'Rafi Khan',
  email: 'rafi@example.test',
  role: 'member' as const,
  temporaryPassword: 'temp-pass-123',
};

const activeAdmins = async () =>
  (await listPeople(admin)).filter((p) => p.role === 'admin' && p.active);

it('a member cannot manage accounts', async () => {
  await expect(addPerson(member, newPerson)).rejects.toThrow(ForbiddenError);
  await expect(changeRole(member, admin.id, 'member')).rejects.toThrow(ForbiddenError);
  await expect(deactivatePerson(member, admin.id)).rejects.toThrow(ForbiddenError);
  await expect(reactivatePerson(member, admin.id)).rejects.toThrow(ForbiddenError);
  await expect(resetPassword(member, admin.id, 'whatever-123')).rejects.toThrow(ForbiddenError);
});

it('anyone signed in can list people, ordered by name', async () => {
  await addPerson(admin, { ...newPerson, name: 'aaron First' });
  expect((await listPeople(member)).map((p) => p.name)[0]).toBe('aaron First');
});

it('a listed person carries no password or other private field', async () => {
  const [first] = await listPeople(member);
  expect(Object.keys(first).sort()).toEqual(
    ['active', 'createdAt', 'email', 'id', 'mustChangePassword', 'name', 'role'].sort(),
  );
  expect(first.createdAt).toBeInstanceOf(Date);
});

it('an added person signs in with the temporary password and must change it', async () => {
  const p = await addPerson(admin, newPerson);
  expect(p).toMatchObject({ role: 'member', active: true, mustChangePassword: true });
  expect(
    (await signIn(newPerson.email, newPerson.temporaryPassword)).user.mustChangePassword,
  ).toBe(true);
});

it('stores the name trimmed and the email lower-cased', async () => {
  const p = await addPerson(admin, {
    ...newPerson,
    name: '  Rafi Khan ',
    email: ' Rafi@Example.TEST ',
  });
  expect(p).toMatchObject({ name: 'Rafi Khan', email: 'rafi@example.test' });
});

it('refuses a duplicate email in any case or spacing', async () => {
  await addPerson(admin, newPerson);
  await expect(addPerson(admin, { ...newPerson, email: ' RAFI@Example.test ' })).rejects.toThrow(
    'Someone with this email already exists.',
  );
  expect((await listPeople(admin)).filter((p) => p.email === 'rafi@example.test')).toHaveLength(1);
});

it('refuses a short temporary password', async () => {
  await expect(addPerson(admin, { ...newPerson, temporaryPassword: 'short' })).rejects.toThrow(
    ZodError,
  );
});

it('refuses an empty name, a malformed email and an unknown role', async () => {
  await expect(addPerson(admin, { ...newPerson, name: '   ' })).rejects.toThrow(ZodError);
  await expect(addPerson(admin, { ...newPerson, email: 'not-an-email' })).rejects.toThrow(
    ZodError,
  );
  await expect(addPerson(admin, { ...newPerson, role: 'owner' as Role })).rejects.toThrow(
    ZodError,
  );
  await expect(changeRole(admin, member.id, 'owner' as Role)).rejects.toThrow(ZodError);
  expect(await listPeople(admin)).toHaveLength(2);
});

it('the last active admin cannot be demoted or deactivated', async () => {
  await expect(changeRole(admin, admin.id, 'member')).rejects.toThrow(
    'There must be at least one active admin.',
  );
  await expect(deactivatePerson(admin, admin.id)).rejects.toThrow(
    'There must be at least one active admin.',
  );
});

it('a deactivated admin does not count as the other admin', async () => {
  await changeRole(admin, member.id, 'admin');
  await deactivatePerson(admin, member.id);
  await expect(changeRole(admin, admin.id, 'member')).rejects.toThrow(
    'There must be at least one active admin.',
  );
  await expect(deactivatePerson(admin, admin.id)).rejects.toThrow(
    'There must be at least one active admin.',
  );
});

it('an admin can be demoted once another admin exists', async () => {
  await changeRole(admin, member.id, 'admin');
  await changeRole(admin, admin.id, 'member');
  expect(
    (await listPeople(member)).filter((p) => p.role === 'admin').map((p) => p.id),
  ).toEqual([member.id]);
});

it('two admins demoting each other at once leaves one admin', async () => {
  await changeRole(admin, member.id, 'admin');
  const second: Viewer = { ...member, role: 'admin' };
  const results = await Promise.allSettled([
    changeRole(admin, second.id, 'member'),
    changeRole(second, admin.id, 'member'),
  ]);
  expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
  expect(await activeAdmins()).toHaveLength(1);
});

it('two admins deactivating each other at once leaves one active admin', async () => {
  await changeRole(admin, member.id, 'admin');
  const second: Viewer = { ...member, role: 'admin' };
  const results = await Promise.allSettled([
    deactivatePerson(admin, second.id),
    deactivatePerson(second, admin.id),
  ]);
  expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
  expect(await activeAdmins()).toHaveLength(1);
});

it('one admin demoting while the other deactivates leaves one active admin', async () => {
  await changeRole(admin, member.id, 'admin');
  const second: Viewer = { ...member, role: 'admin' };
  const results = await Promise.allSettled([
    changeRole(admin, second.id, 'member'),
    deactivatePerson(second, admin.id),
  ]);
  expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
  expect(await activeAdmins()).toHaveLength(1);
});

it('someone who is no longer an admin cannot act from a page they still have open', async () => {
  await changeRole(admin, member.id, 'admin');
  const second: Viewer = { ...member, role: 'admin' };
  await changeRole(admin, second.id, 'member');
  // `second` still says admin, as an old page would; the database says member.
  await expect(changeRole(second, admin.id, 'member')).rejects.toThrow(ForbiddenError);
  await expect(deactivatePerson(second, admin.id)).rejects.toThrow(ForbiddenError);
  expect(await activeAdmins()).toHaveLength(1);
});

it('deactivating signs the person out at once and blocks sign-in; reactivating restores it', async () => {
  await signIn(member.email, 'seed-pass-123');
  await deactivatePerson(admin, member.id);
  expect(
    (await pool.query('select count(*)::int as n from session where user_id = $1', [member.id]))
      .rows[0].n,
  ).toBe(0);
  await expect(signIn(member.email, 'seed-pass-123')).rejects.toThrow(/deactivated/);
  expect((await listPeople(admin)).find((p) => p.id === member.id)).toMatchObject({
    name: member.name,
    active: false,
  });
  await reactivatePerson(admin, member.id);
  await expect(signIn(member.email, 'seed-pass-123')).resolves.toBeTruthy();
});

it('resetting a password ends sessions and forces a change', async () => {
  await signIn(member.email, 'seed-pass-123');
  await resetPassword(admin, member.id, 'new-temp-456');
  expect(
    (await pool.query('select count(*)::int as n from session where user_id = $1', [member.id]))
      .rows[0].n,
  ).toBe(0);
  await expect(signIn(member.email, 'seed-pass-123')).rejects.toThrow();
  expect((await signIn(member.email, 'new-temp-456')).user.mustChangePassword).toBe(true);
});

it('resetting a password also ends a pause on signing in with that email', async () => {
  const now = Date.now();
  const office = '203.0.113.77';
  // Five wrong passwords: the next try from there would have to wait.
  for (let i = 0; i < 5; i += 1) expect(signInThrottle.begin(member.email, office, now)).toBe(0);
  expect(signInThrottle.begin(member.email, office, now)).toBe(15);

  await resetPassword(admin, member.id, 'new-temp-456');
  // The temporary password can be used at once.
  expect(signInThrottle.begin(member.email, office, now)).toBe(0);
});

it('refuses a short password on reset and leaves the old one working', async () => {
  await expect(resetPassword(admin, member.id, 'short')).rejects.toThrow(ZodError);
  await expect(signIn(member.email, 'seed-pass-123')).resolves.toBeTruthy();
});

it('an unknown person is not found', async () => {
  await expect(deactivatePerson(admin, 'no-such-id')).rejects.toThrow(NotFoundError);
  await expect(reactivatePerson(admin, 'no-such-id')).rejects.toThrow(NotFoundError);
  await expect(changeRole(admin, 'no-such-id', 'admin')).rejects.toThrow(NotFoundError);
  await expect(resetPassword(admin, 'no-such-id', 'new-temp-456')).rejects.toThrow(NotFoundError);
});

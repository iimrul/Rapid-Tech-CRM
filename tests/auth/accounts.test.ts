import { beforeEach, expect, it } from 'vitest';
import { pool } from '@/db';
import { auth } from '@/server/auth/auth';
import {
  createAccount,
  endSessions,
  setMustChangePassword,
  setPassword,
} from '@/server/people/accounts';
import { RuleError } from '@/server/result';
import { resetDb } from '../helpers/db';

const asha = {
  name: 'Asha Rahman',
  email: 'asha@example.test',
  role: 'member' as const,
  password: 'first-pass-123',
  mustChangePassword: true,
};

const signIn = (email: string, password: string) =>
  auth.api.signInEmail({ body: { email, password } });

beforeEach(resetDb);

it('a created account can sign in and carries its flags', async () => {
  await createAccount(asha);
  const res = await signIn(asha.email, asha.password);
  expect(res.user).toMatchObject({
    email: 'asha@example.test',
    role: 'member',
    active: true,
    mustChangePassword: true,
  });
});

it('keeps the role it was given', async () => {
  const { id } = await createAccount({ ...asha, role: 'admin' });
  const { rows } = await pool.query('select role, name from "user" where id = $1', [id]);
  expect(rows[0]).toEqual({ role: 'admin', name: 'Asha Rahman' });
});

it('a wrong password is refused', async () => {
  await createAccount(asha);
  await expect(signIn(asha.email, 'wrong-pass-123')).rejects.toThrow();
});

it('trims and lower-cases the email, and sign-in ignores case', async () => {
  await createAccount({ ...asha, email: '  Asha@Example.TEST ' });
  expect((await signIn('ASHA@example.test', asha.password)).user.email).toBe(
    'asha@example.test',
  );
});

it('refuses a second account whose email differs only by case', async () => {
  await createAccount(asha);
  await expect(createAccount({ ...asha, email: 'ASHA@EXAMPLE.TEST' })).rejects.toThrow(RuleError);
  await expect(createAccount({ ...asha, email: 'ASHA@EXAMPLE.TEST' })).rejects.toThrow(
    'Someone with this email already exists.',
  );
  expect((await pool.query('select count(*)::int as n from "user"')).rows[0].n).toBe(1);
});

it('two requests for the same new email create one account', async () => {
  const results = await Promise.allSettled([createAccount(asha), createAccount(asha)]);
  expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
  const refused = results.find((r) => r.status === 'rejected') as PromiseRejectedResult;
  expect(refused.reason).toBeInstanceOf(RuleError);
  expect((await pool.query('select count(*)::int as n from "user"')).rows[0].n).toBe(1);
  expect((await pool.query('select count(*)::int as n from account')).rows[0].n).toBe(1);
});

it('refuses a password outside 8 to 128 characters', async () => {
  await expect(createAccount({ ...asha, password: 'short-7' })).rejects.toThrow(
    'Use at least 8 characters.',
  );
  await expect(createAccount({ ...asha, password: 'x'.repeat(129) })).rejects.toThrow(
    'Use at most 128 characters.',
  );
  expect((await pool.query('select count(*)::int as n from "user"')).rows[0].n).toBe(0);
});

it('public sign-up is off', async () => {
  await expect(
    auth.api.signUpEmail({
      body: { name: 'X', email: 'x@example.test', password: 'whatever-123' },
    }),
  ).rejects.toThrow();
  expect((await pool.query('select count(*)::int as n from "user"')).rows[0].n).toBe(0);
});

it('an inactive person cannot sign in', async () => {
  const { id } = await createAccount(asha);
  await pool.query('update "user" set active = false where id = $1', [id]);
  await expect(signIn(asha.email, asha.password)).rejects.toThrow(/deactivated/);
  expect((await pool.query('select count(*)::int as n from session')).rows[0].n).toBe(0);
});

it('setPassword replaces the password and sets the flag', async () => {
  const { id } = await createAccount({ ...asha, mustChangePassword: false });
  await setPassword(id, 'second-pass-456', { mustChangePassword: true });
  await expect(signIn(asha.email, asha.password)).rejects.toThrow();
  expect((await signIn(asha.email, 'second-pass-456')).user.mustChangePassword).toBe(true);
});

it('setMustChangePassword flips only the flag', async () => {
  const { id } = await createAccount(asha);
  await setMustChangePassword(id, false);
  expect((await signIn(asha.email, asha.password)).user.mustChangePassword).toBe(false);
});

it('endSessions removes every session of that person only', async () => {
  const { id } = await createAccount(asha);
  await createAccount({ ...asha, email: 'other@example.test' });
  await signIn(asha.email, asha.password);
  await signIn(asha.email, asha.password);
  await signIn('other@example.test', asha.password);
  await endSessions(id);
  expect(
    (await pool.query('select count(*)::int as n from session where user_id = $1', [id])).rows[0].n,
  ).toBe(0);
  expect((await pool.query('select count(*)::int as n from session')).rows[0].n).toBe(1);
});

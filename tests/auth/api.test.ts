import { eq } from 'drizzle-orm';
import { beforeEach, expect, it } from 'vitest';
import { db } from '@/db';
import { user } from '@/db/schema';
import { auth } from '@/server/auth/auth';
import { createAccount } from '@/server/people/accounts';
import { resetDb } from '../helpers/db';

// The sign-in library can answer requests of its own (/api/auth/*). The app
// gives it no web address (the screens sign in through server actions), so
// none can reach it today; these tests send such requests straight to the
// library, so that it stays safe even if it is given one again.

const ORIGIN = 'http://localhost:3000';

const mo = {
  name: 'Mo Member',
  email: 'mo@example.test',
  role: 'member' as const,
  password: 'first-pass-123',
  mustChangePassword: true,
};

const post = (path: string, body: unknown, cookie?: string): Promise<Response> =>
  auth.handler(
    new Request(`${ORIGIN}/api/auth${path}`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin: ORIGIN,
        ...(cookie ? { cookie } : {}),
      },
      body: JSON.stringify(body),
    }),
  );

/** Signs in over HTTP and gives back the session cookie. */
const signedInCookie = async (): Promise<string> => {
  const response = await post('/sign-in/email', { email: mo.email, password: mo.password });
  expect(response.status).toBe(200);
  return response.headers
    .getSetCookie()
    .map((cookie) => cookie.split(';')[0])
    .join('; ');
};

const stored = async () => {
  const [row] = await db.select().from(user).where(eq(user.email, mo.email));
  return row;
};

beforeEach(async () => {
  await resetDb();
  await createAccount(mo);
});

it('a signed-in person can reach the sign-in API with their session', async () => {
  // Without this, the refusals below could pass for the wrong reason.
  const response = await post('/update-user', { name: 'Mo M.' }, await signedInCookie());
  expect(response.status).toBe(200);
  expect((await stored())?.name).toBe('Mo M.');
});

it.each([
  ['make themselves an admin', { role: 'admin' }],
  ['skip choosing their own password', { mustChangePassword: false }],
  ['switch their own account off or on', { active: false }],
])('a signed-in person cannot %s through the sign-in API', async (_what, change) => {
  const cookie = await signedInCookie();

  await post('/update-user', change, cookie);
  await post('/update-user', { name: 'Mo M.', ...change }, cookie);

  expect(await stored()).toMatchObject({ role: 'member', mustChangePassword: true, active: true });
});

it('nobody can make themselves an account through the sign-in API', async () => {
  const response = await post('/sign-up/email', {
    name: 'Walk In',
    email: 'walk-in@example.test',
    password: 'walk-in-pass-123',
    role: 'admin',
  });

  expect(response.status).toBeGreaterThanOrEqual(400);
  expect(await db.select().from(user)).toHaveLength(1);
});

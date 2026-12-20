import { drizzleAdapter } from '@better-auth/drizzle-adapter';
import { betterAuth } from 'better-auth';
import { APIError } from 'better-auth/api';
import { nextCookies } from 'better-auth/next-js';
import { eq } from 'drizzle-orm';
import { db } from '@/db';
import * as schema from '@/db/schema';
import { env } from '@/env';

export const DEACTIVATED_MESSAGE =
  'This account has been deactivated. Ask an admin to reactivate it.';

export const MIN_PASSWORD_LENGTH = 8;
export const MAX_PASSWORD_LENGTH = 128;

/**
 * Sign-in and sessions. Notes on the choices here:
 * - There is no public sign-up; accounts are made by an admin (see
 *   src/server/people/accounts.ts).
 * - Sessions live in the database and are read from it on every request
 *   (the cookie cache is left off), so ending a session takes effect at once.
 * - The three extra fields cannot be set from the browser (`input: false`).
 */
export const auth = betterAuth({
  baseURL: env.BETTER_AUTH_URL,
  secret: env.BETTER_AUTH_SECRET,
  database: drizzleAdapter(db, { provider: 'pg', schema }),
  emailAndPassword: {
    enabled: true,
    disableSignUp: true,
    minPasswordLength: MIN_PASSWORD_LENGTH,
    maxPasswordLength: MAX_PASSWORD_LENGTH,
  },
  user: {
    additionalFields: {
      role: { type: 'string', required: true, defaultValue: 'member', input: false },
      active: { type: 'boolean', required: true, defaultValue: true, input: false },
      mustChangePassword: { type: 'boolean', required: true, defaultValue: true, input: false },
    },
  },
  databaseHooks: {
    session: {
      create: {
        // A deactivated person gets no session, whatever their password.
        before: async (session) => {
          const [person] = await db
            .select({ active: schema.user.active })
            .from(schema.user)
            .where(eq(schema.user.id, session.userId));
          if (!person?.active) {
            throw new APIError('FORBIDDEN', { message: DEACTIVATED_MESSAGE });
          }
        },
      },
    },
  },
  // nextCookies must stay last: it writes the session cookie from server actions.
  plugins: [nextCookies()],
});

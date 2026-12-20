import { eq } from 'drizzle-orm';
import { db } from '@/db';
import { user } from '@/db/schema';
import { auth, MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH } from '@/server/auth/auth';
import type { Role } from '@/server/auth/viewer';
import { NotFoundError, RuleError } from '@/server/result';

// The only place that creates accounts and writes passwords. Nothing here
// checks permissions: only scripts/, tests, src/server/auth/actions.ts and
// src/server/people/service.ts may call these, after doing their own checks.
//
// Passwords are always hashed by Better Auth's own hasher and stored through
// its own adapter, so its sign-in can verify them.

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function assertPassword(password: string): void {
  if (password.length < MIN_PASSWORD_LENGTH) {
    throw new RuleError(`Use at least ${MIN_PASSWORD_LENGTH} characters.`);
  }
  if (password.length > MAX_PASSWORD_LENGTH) {
    throw new RuleError(`Use at most ${MAX_PASSWORD_LENGTH} characters.`);
  }
}

const EMAIL_TAKEN = 'Someone with this email already exists.';

export async function createAccount(input: {
  name: string;
  email: string;
  role: Role;
  password: string;
  mustChangePassword: boolean;
}): Promise<{ id: string }> {
  const email = normalizeEmail(input.email);
  assertPassword(input.password);

  const ctx = await auth.$context;
  if (await ctx.internalAdapter.findUserByEmail(email)) throw new RuleError(EMAIL_TAKEN);

  const passwordHash = await ctx.password.hash(input.password);

  let created: { id: string };
  try {
    created = await ctx.internalAdapter.createUser(
      {
        name: input.name.trim(),
        email,
        emailVerified: false,
        role: input.role,
        active: true,
        mustChangePassword: input.mustChangePassword,
      },
      { method: 'admin' },
    );
  } catch (error) {
    // Two requests for the same new email at the same moment: the database's
    // unique rule stops the second one. Report it as the rule it is.
    if (await ctx.internalAdapter.findUserByEmail(email)) throw new RuleError(EMAIL_TAKEN);
    throw error;
  }

  try {
    await ctx.internalAdapter.linkAccount({
      userId: created.id,
      providerId: 'credential',
      accountId: created.id,
      password: passwordHash,
    });
  } catch (error) {
    // Never leave behind a person who has no way to sign in.
    await ctx.internalAdapter.deleteUser(created.id);
    throw error;
  }

  return { id: created.id };
}

export async function setPassword(
  userId: string,
  password: string,
  opts: { mustChangePassword: boolean },
): Promise<void> {
  assertPassword(password);

  const ctx = await auth.$context;
  if (!(await ctx.internalAdapter.findUserById(userId))) throw new NotFoundError();

  await ctx.internalAdapter.updatePassword(userId, await ctx.password.hash(password));
  await setMustChangePassword(userId, opts.mustChangePassword);
}

export async function setMustChangePassword(userId: string, value: boolean): Promise<void> {
  await db
    .update(user)
    .set({ mustChangePassword: value, updatedAt: new Date() })
    .where(eq(user.id, userId));
}

/** Signs the person out everywhere. */
export async function endSessions(userId: string): Promise<void> {
  const ctx = await auth.$context;
  await ctx.internalAdapter.deleteUserSessions(userId);
}

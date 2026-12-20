import { text } from 'node:stream/consumers';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { db, pool } from '@/db';
import { user } from '@/db/schema';
import { createAccount } from '@/server/people/accounts';
import { RuleError } from '@/server/result';
import { CancelledError, readLine } from './prompt';

// Creates the first admin. Run with: pnpm setup:admin
// It asks for a name, an email and a password. The password is not shown
// while it is typed and is never printed.

type Answers = { name: string; email: string; password: string };

async function askAtKeyboard(): Promise<Answers> {
  const name = await readLine('Name: ', { echo: true });
  const email = await readLine('Email: ', { echo: true });
  const password = await readLine('Password (8 characters or more, not shown): ', { echo: false });
  const again = await readLine('Password again: ', { echo: false });
  if (password !== again) throw new RuleError('The two passwords do not match.');
  return { name, email, password };
}

/** For automated use: three lines on standard input (name, email, password). */
async function readPiped(): Promise<Answers> {
  const [name = '', email = '', password = ''] = (await text(process.stdin)).split(/\r?\n/);
  return { name, email, password };
}

const answersSchema = z.object({
  name: z.string().trim().min(1, 'Enter a name.'),
  email: z.email('Enter a valid email address.'),
  password: z.string(),
});

async function main(): Promise<void> {
  const force = process.argv.includes('--force');

  const [existing] = await db
    .select({ id: user.id })
    .from(user)
    .where(eq(user.role, 'admin'))
    .limit(1);
  if (existing && !force) {
    throw new RuleError('An admin already exists. Run again with --force to add another.');
  }

  const raw = process.stdin.isTTY ? await askAtKeyboard() : await readPiped();
  const parsed = answersSchema.safeParse({ ...raw, email: raw.email.trim() });
  if (!parsed.success) throw new RuleError(parsed.error.issues[0].message);

  await createAccount({ ...parsed.data, role: 'admin', mustChangePassword: false });
  console.log('Admin created.');
}

main()
  .catch((error: unknown) => {
    // A broken rule or a cancel is a message for the person; anything else is a fault.
    const expected = error instanceof RuleError || error instanceof CancelledError;
    console.error(expected ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => pool.end());

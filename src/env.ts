import { z } from 'zod';

/** True for a time zone name this machine knows, such as "Asia/Dhaka". */
function isTimeZone(name: string): boolean {
  try {
    new Intl.DateTimeFormat('en', { timeZone: name });
    return true;
  } catch {
    return false;
  }
}

const schema = z.object({
  DATABASE_URL: z.string().min(1),
  BETTER_AUTH_SECRET: z.string().min(32),
  BETTER_AUTH_URL: z.url(),
  // Which day counts as "today". Left out (or empty), the machine's own zone is used.
  BUSINESS_TIME_ZONE: z
    .string()
    .trim()
    .refine((name) => name === '' || isTimeZone(name))
    .transform((name) => (name === '' ? undefined : name))
    .optional(),
  // Where attached files are kept on this machine. Left out, storage/files.
  FILES_DIR: z
    .string()
    .trim()
    .transform((folder) => (folder === '' ? undefined : folder))
    .optional(),
  // The password a scheduler sends to /jobs/daily. Left out, that address is not found.
  CRON_SECRET: z
    .string()
    .trim()
    .refine((secret) => secret === '' || secret.length >= 32)
    .transform((secret) => (secret === '' ? undefined : secret))
    .optional(),
});

export type Env = z.infer<typeof schema>;

/** Validates the environment. The error names every missing or invalid variable. */
export function parseEnv(source: Record<string, string | undefined>): Env {
  const result = schema.safeParse(source);
  if (!result.success) {
    const names = [...new Set(result.error.issues.map((issue) => issue.path.join('.')))];
    throw new Error(
      `Missing or invalid environment variables: ${names.join(', ')}. See .env.example.`,
    );
  }
  return result.data;
}

export const env: Env = parseEnv(process.env);

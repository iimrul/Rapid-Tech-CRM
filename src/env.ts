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

/** A setting that may be left out; empty counts as left out. */
const optionalSetting = () =>
  z
    .string()
    .trim()
    .transform((value) => (value === '' ? undefined : value))
    .optional();

// The placeholder in .env.example. Anyone can read it, so it is never accepted.
const EXAMPLE_SECRET = 'replace-me-with-a-generated-secret-of-32-plus-characters';

const schema = z.object({
  DATABASE_URL: z.string().min(1),
  BETTER_AUTH_SECRET: z
    .string()
    .min(32)
    .refine((secret) => secret !== EXAMPLE_SECRET),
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
  // Email, for the morning email. Set up only with both SMTP_HOST and MAIL_FROM.
  SMTP_HOST: optionalSetting(),
  // Left out (or empty), 587.
  SMTP_PORT: z
    .string()
    .trim()
    .refine((port) => port === '' || (/^\d{1,5}$/.test(port) && Number(port) <= 65535))
    .transform((port) => (port === '' ? 587 : Number(port)))
    .optional()
    .transform((port) => port || 587),
  // "true" for a server that speaks TLS from the start (usually port 465).
  SMTP_SECURE: z
    .enum(['true', 'false', ''])
    .optional()
    .transform((secure) => secure === 'true'),
  SMTP_USER: optionalSetting(),
  SMTP_PASSWORD: optionalSetting(),
  // Who the email is from, such as "Rapid Tech CRM <crm@example.com>".
  MAIL_FROM: optionalSetting(),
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

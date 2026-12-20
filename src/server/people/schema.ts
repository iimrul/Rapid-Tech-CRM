import { z } from 'zod';
import { MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH } from '@/server/auth/auth';

// What may be typed in when managing the team. The messages are shown under
// the fields as they are.

export const roleSchema = z.enum(['admin', 'member'], { error: 'Choose Admin or Member.' });

export const temporaryPasswordSchema = z
  .string({ error: 'Enter a temporary password.' })
  .min(MIN_PASSWORD_LENGTH, `Use at least ${MIN_PASSWORD_LENGTH} characters.`)
  .max(MAX_PASSWORD_LENGTH, `Use at most ${MAX_PASSWORD_LENGTH} characters.`);

export const addPersonSchema = z.object({
  name: z
    .string({ error: 'Enter a name.' })
    .trim()
    .min(1, 'Enter a name.')
    .max(100, 'Use at most 100 characters.'),
  email: z
    .string({ error: 'Enter an email address.' })
    .trim()
    .toLowerCase()
    .max(254, 'This email address is too long.')
    .pipe(z.email('Enter a valid email address.')),
  role: roleSchema,
  temporaryPassword: temporaryPasswordSchema,
});

export type AddPersonInput = z.input<typeof addPersonSchema>;

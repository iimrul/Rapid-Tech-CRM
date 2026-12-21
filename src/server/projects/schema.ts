import { z } from 'zod';
import { LAST_STAGE, PROJECT_STATUSES, SERVICE_TYPES } from '@/lib/project-stages';
import {
  optionalDate,
  optionalMoney,
  optionalPersonId,
  optionalText,
  requiredText,
} from '@/server/text-rules';

// What may be typed in about a project. The messages are shown under the
// fields as they are. (How text, empty fields and fields left out are treated
// is in text-rules.ts.) No defaults here: the service applies them on create,
// so an edit never writes a default over a stored value.

const CHOOSE_KIND = 'Choose the kind of work.';
export const serviceTypeSchema = z.enum(SERVICE_TYPES, { error: CHOOSE_KIND });

export const projectSchema = z.object({
  name: requiredText(200, 'Enter the project’s name.'),
  // Whether it is a client, and an active one, is the service's to check.
  clientId: requiredText(100, 'Choose a client.'),
  serviceType: z.string({ error: CHOOSE_KIND }).pipe(serviceTypeSchema),
  startDate: optionalDate(),
  dueDate: optionalDate(),
  // An empty choice means "no owner".
  ownerId: optionalPersonId(),
  description: optionalText(5000),
  budget: optionalMoney(),
});

/** A stage is its position among the five of the project's kind of work. */
export const stageSchema = z
  .number({ error: 'Choose a stage.' })
  .int('Choose a stage.')
  .min(0, 'Choose a stage.')
  .max(LAST_STAGE, 'Choose a stage.');

// Completed is not here: it is reached through the last stage.
export const projectStatusChangeSchema = z.enum(['on_hold', 'cancelled', 'resumed'], {
  error: 'Choose On hold, Cancelled or Resume.',
});

export const projectListStatusSchema = z.enum([...PROJECT_STATUSES, 'all'], {
  error: 'Choose a status.',
});

export type ProjectInput = z.input<typeof projectSchema>;
export type ProjectStatusChange = z.infer<typeof projectStatusChangeSchema>;

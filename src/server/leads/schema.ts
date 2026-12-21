import { z } from 'zod';
import { LEAD_SOURCES, OPEN_LEAD_STAGES } from '@/lib/lead-stages';
import { SERVICE_TYPES, type ServiceType } from '@/lib/project-stages';
import { clientSchema, contactSchema } from '@/server/clients/schema';
import {
  blankToNull,
  optionalEmail,
  optionalMoney,
  optionalPersonId,
  optionalText,
  requiredText,
} from '@/server/text-rules';

// What may be typed in about a lead. The messages are shown under the fields
// as they are. (How text, empty fields and fields left out are treated is in
// text-rules.ts.) No defaults here: the service applies them on create, so an
// edit never writes a default over a stored value.

const CHOOSE_SOURCE = 'Choose where the lead came from.';
const CHOOSE_SERVICES = 'Choose from the three kinds of work.';

const isServiceType = (value: string): value is ServiceType =>
  (SERVICE_TYPES as readonly string[]).includes(value);

export const leadSchema = z.object({
  contactName: requiredText(200, 'Enter the contact’s name.'),
  company: optionalText(200),
  email: optionalEmail(),
  phone: optionalText(50),
  // An empty choice means "not known".
  source: z
    .string({ error: CHOOSE_SOURCE })
    .trim()
    .transform(blankToNull)
    .pipe(z.enum(LEAD_SOURCES, { error: CHOOSE_SOURCE }).nullable())
    .optional(),
  // Any of the three kinds, kept in their own order and once each.
  services: z
    .array(z.string({ error: CHOOSE_SERVICES }), { error: CHOOSE_SERVICES })
    .max(SERVICE_TYPES.length * 2, CHOOSE_SERVICES)
    .refine((list) => list.every(isServiceType), CHOOSE_SERVICES)
    .transform((list) => SERVICE_TYPES.filter((type) => list.includes(type)))
    .optional(),
  // An empty choice means "no owner". Whether it is an active person is the service's to check.
  ownerId: optionalPersonId(),
  notes: optionalText(5000),
  // Money: only an admin's form has this field.
  estimatedValue: optionalMoney(),
});

/** A plain move along the pipeline. Won and Lost have their own steps. */
export const openLeadStageSchema = z.enum(OPEN_LEAD_STAGES, {
  error: 'Choose New, Contacted or Proposal sent.',
});

export const lostReasonSchema = requiredText(500, 'Say why the lead was lost.');

export const leadListShowSchema = z.enum(['open', 'all'], {
  error: 'Choose Open leads or All leads.',
});

/**
 * Who a won lead becomes: a new client (its fields checked as a client's and
 * a contact's are, under the win form's own field names), or an existing one.
 * Whether that one is active is the service's to check.
 */
export const winChoiceSchema = z.discriminatedUnion(
  'client',
  [
    z.object({
      client: z.literal('new'),
      name: clientSchema.shape.name,
      contactName: contactSchema.shape.name,
      email: contactSchema.shape.email,
      phone: contactSchema.shape.phone,
    }),
    z.object({
      client: z.literal('existing'),
      clientId: z.string({ error: 'Choose an active client.' }),
      addContact: z.boolean({ error: 'Choose whether to add the contact.' }),
    }),
  ],
  { error: 'Choose a new or an existing client.' },
);

export type LeadInput = z.input<typeof leadSchema>;
export type WinChoice = z.input<typeof winChoiceSchema>;

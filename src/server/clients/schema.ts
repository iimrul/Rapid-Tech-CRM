import { z } from 'zod';
import {
  blankToNull,
  optionalPersonId,
  optionalText,
  requiredText,
  tooLong,
} from '@/server/text-rules';

// What may be typed in about a client and its contacts. The messages are
// shown under the fields as they are. (How text, empty fields and fields left
// out are treated is in text-rules.ts.)

// "acme.example" and "acme.example:8080" have no scheme; "http://…" and
// "javascript:…" do.
const HAS_SCHEME = /^[a-z][a-z0-9+.-]*:(?!\d)/i;

/** True for an address a browser would open as a web page. */
function opensAWebPage(address: string): boolean {
  try {
    const { protocol, hostname } = new URL(address);
    return (protocol === 'https:' || protocol === 'http:') && hostname !== '';
  } catch {
    return false;
  }
}

// The website is shown as a link, so only http and https addresses are kept.
const website = z
  .string()
  .trim()
  .transform((value) => {
    if (value === '') return null;
    return HAS_SCHEME.test(value) ? value : `https://${value}`;
  })
  .pipe(
    z
      .string()
      .max(200, tooLong(200))
      .refine(opensAWebPage, 'Enter a web address, like example.com.')
      .nullable(),
  )
  .optional();

const email = z
  .string()
  .trim()
  .toLowerCase()
  .max(254, 'This email address is too long.')
  .transform(blankToNull)
  .pipe(z.email('Enter a valid email address.').nullable())
  .optional();

export const clientSchema = z.object({
  name: requiredText(200, 'Enter the client’s name.'),
  industry: optionalText(100),
  website,
  address: optionalText(500),
  // An empty choice means "no owner".
  ownerId: optionalPersonId(),
  notes: optionalText(5000),
});

export const contactSchema = z.object({
  name: requiredText(200, 'Enter the contact’s name.'),
  jobTitle: optionalText(100),
  email,
  phone: optionalText(50),
  mobile: optionalText(50),
});

export const newClientSchema = clientSchema.extend({
  firstContact: contactSchema.optional(),
});

export const clientStatusSchema = z.enum(['active', 'inactive'], {
  error: 'Choose Active or Inactive.',
});

export const clientListStatusSchema = z.enum(['active', 'inactive', 'all'], {
  error: 'Choose Active, Inactive or All.',
});

export type ClientInput = z.input<typeof clientSchema>;
export type ContactInput = z.input<typeof contactSchema>;
export type NewClientInput = z.input<typeof newClientSchema>;

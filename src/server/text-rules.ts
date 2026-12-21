import { z } from 'zod';
import { isPlainDate } from '@/lib/dates';
import { moneyToMinor } from '@/lib/money';

// The building blocks of what may be typed in. The messages are shown under
// the fields as they are. All text is trimmed; an optional field left empty
// comes out as null ("nothing"), and one left out stays undefined ("not
// given"), which an edit treats as "leave as it is".

export const tooLong = (max: number) => `Use at most ${max} characters.`;

/**
 * Refuses what was sent with that message under one field, the way the form
 * shows it, for a rule that needs more than the field itself (the database,
 * or another field).
 */
export function refuseField(field: string, message: string): never {
  throw new z.ZodError([{ code: 'custom', path: [field], message, input: undefined }]);
}
export const blankToNull = (value: string) => (value === '' ? null : value);

export const requiredText = (max: number, missing: string) =>
  z.string({ error: missing }).trim().min(1, missing).max(max, tooLong(max));

export const optionalText = (max: number) =>
  z.string().trim().max(max, tooLong(max)).transform(blankToNull).optional();

/** A person chosen in a select. An empty choice means "nobody". */
export const optionalPersonId = () =>
  z.string().trim().max(100).transform(blankToNull).nullable().optional();

/** An email address, kept in small letters. An empty field means "none". */
export const optionalEmail = () =>
  z
    .string()
    .trim()
    .toLowerCase()
    .max(254, 'This email address is too long.')
    .transform(blankToNull)
    .pipe(z.email('Enter a valid email address.').nullable())
    .optional();

export const BAD_AMOUNT = 'Enter an amount, like 1500 or 1,500.50.';

/**
 * An amount of money as it was typed, kept as whole minor units. Empty clears
 * it; anything that is not a plain amount is refused, never rounded.
 */
export const optionalMoney = () =>
  z
    .string()
    .trim()
    .transform((typed, context) => {
      if (typed === '') return null;
      const minor = moneyToMinor(typed);
      if (minor === null) {
        context.addIssue({ code: 'custom', message: BAD_AMOUNT });
        return z.NEVER;
      }
      return minor;
    })
    .optional();

/** A plain date from a date field (YYYY-MM-DD). An empty field means "no date". */
export const optionalDate = () =>
  z
    .string()
    .trim()
    .transform(blankToNull)
    .pipe(z.string().refine(isPlainDate, 'Enter a real date.').nullable())
    .optional();

import { z } from 'zod';
import { isPlainDate } from '@/lib/dates';

// The building blocks of what may be typed in. The messages are shown under
// the fields as they are. All text is trimmed; an optional field left empty
// comes out as null ("nothing"), and one left out stays undefined ("not
// given"), which an edit treats as "leave as it is".

export const tooLong = (max: number) => `Use at most ${max} characters.`;
export const blankToNull = (value: string) => (value === '' ? null : value);

export const requiredText = (max: number, missing: string) =>
  z.string({ error: missing }).trim().min(1, missing).max(max, tooLong(max));

export const optionalText = (max: number) =>
  z.string().trim().max(max, tooLong(max)).transform(blankToNull).optional();

/** A person chosen in a select. An empty choice means "nobody". */
export const optionalPersonId = () =>
  z.string().trim().max(100).transform(blankToNull).nullable().optional();

/** A plain date from a date field (YYYY-MM-DD). An empty field means "no date". */
export const optionalDate = () =>
  z
    .string()
    .trim()
    .transform(blankToNull)
    .pipe(z.string().refine(isPlainDate, 'Enter a real date.').nullable())
    .optional();

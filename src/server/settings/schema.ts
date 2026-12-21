import { z } from 'zod';
import { parsePercent } from '@/lib/percent';
import { isTimeZone } from '@/lib/time-zones';
import {
  blankToNull,
  optionalEmail,
  optionalText,
  requiredText,
  tooLong,
} from '@/server/text-rules';

export const BAD_RATE = 'Enter a tax percentage from 0 to 100, like 5 or 7.5.';
const BAD_NUMBER = 'Enter a whole number of 1 or more.';
const NUMBER_TOO_BIG = 'Enter a number no larger than 999999.';
const BAD_CODE = 'Enter a 3-letter currency code, like USD.';
const BAD_ZONE = 'Choose a time zone from the list.';
export const BAD_LOGO = 'Choose a PNG or JPEG image of 500 KB or less.';

/** The largest logo kept: small enough for the PDF and for one form to carry. */
export const MAX_LOGO_BYTES = 500 * 1024;

/** A percentage as typed; empty means none (0 %). */
export const percentText = () =>
  z
    .string()
    .trim()
    .transform((typed, context) => {
      if (typed === '') return 0;
      const hundredths = parsePercent(typed);
      if (hundredths === null) {
        context.addIssue({ code: 'custom', message: BAD_RATE });
        return z.NEVER;
      }
      return hundredths;
    });

/**
 * What an admin may change in Settings, as typed. A field left out is left as
 * it is; an optional field left empty is cleared.
 */
export const settingsSchema = z.object({
  businessName: requiredText(200, 'Enter the business name.').optional(),
  address: optionalText(500),
  phone: optionalText(50),
  email: optionalEmail(),
  taxNumber: optionalText(100),
  currencyCode: z
    .string()
    .trim()
    .toUpperCase()
    .transform(blankToNull)
    .pipe(z.string().regex(/^[A-Z]{3}$/, BAD_CODE).nullable())
    .optional(),
  currencySymbol: optionalText(5),
  invoicePrefix: z.string().trim().max(10, tooLong(10)).optional(),
  nextInvoiceNumber: z
    .string()
    .trim()
    .transform((typed, context) => {
      if (!/^\d{1,7}$/.test(typed) || Number(typed) < 1) {
        context.addIssue({ code: 'custom', message: BAD_NUMBER });
        return z.NEVER;
      }
      if (Number(typed) > 999_999) {
        context.addIssue({ code: 'custom', message: NUMBER_TOO_BIG });
        return z.NEVER;
      }
      return Number(typed);
    })
    .optional(),
  defaultTaxRate: percentText().optional(),
  paymentInstructions: optionalText(2000),
  timeZone: z
    .string()
    .trim()
    .transform(blankToNull)
    .pipe(z.string().refine(isTimeZone, BAD_ZONE).nullable())
    .optional(),
});

export type SettingsInput = z.input<typeof settingsSchema>;

/** The kind of picture the bytes are, or null when they are neither PNG nor JPEG. */
export function imageType(bytes: Uint8Array): 'image/png' | 'image/jpeg' | null {
  const starts = (...signature: number[]) => signature.every((byte, at) => bytes[at] === byte);
  if (starts(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return 'image/png';
  if (starts(0xff, 0xd8, 0xff)) return 'image/jpeg';
  return null;
}

export const logoSchema = z.object({
  logo: z
    .instanceof(Uint8Array, { message: BAD_LOGO })
    .refine(
      (bytes) => bytes.length > 0 && bytes.length <= MAX_LOGO_BYTES && imageType(bytes) !== null,
      BAD_LOGO,
    ),
});

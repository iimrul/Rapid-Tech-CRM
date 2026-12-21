import { z } from 'zod';
import { isPlainDate } from '@/lib/dates';
import { parseQuantity } from '@/lib/invoice-math';
import { moneyToMinor } from '@/lib/money';
import { PAYMENT_METHODS } from '@/lib/payments';
import { percentText } from '@/server/settings/schema';
import { BAD_AMOUNT, blankToNull, optionalText, requiredText } from '@/server/text-rules';

export { refuseField } from '@/server/text-rules';

export const MAX_LINES = 100;
const BAD_QUANTITY = 'Enter a quantity more than 0, like 1 or 2.5.';
const BAD_PRICE = 'Enter a price, like 1500 or 1,500.50.';

const requiredDate = (missing: string) =>
  z.string({ error: missing }).trim().min(1, missing).refine(isPlainDate, 'Enter a real date.');

/** An amount as typed, in minor units; `allowZero` for a price, not for a payment. */
const amountText = (message: string, allowZero: boolean) =>
  z.string({ error: message }).transform((typed, context) => {
    const minor = moneyToMinor(typed);
    if (minor === null || (!allowZero && minor === 0)) {
      context.addIssue({ code: 'custom', message });
      return z.NEVER;
    }
    return minor;
  });

const lineSchema = z.object({
  description: requiredText(500, 'Describe this line.'),
  quantity: z.string({ error: BAD_QUANTITY }).transform((typed, context) => {
    const thousandths = parseQuantity(typed);
    if (thousandths === null) {
      context.addIssue({ code: 'custom', message: BAD_QUANTITY });
      return z.NEVER;
    }
    return thousandths;
  }),
  unitPrice: amountText(BAD_PRICE, true),
});

/**
 * An invoice as typed. The client and project are checked by the service
 * (they must exist, and the project must be the client's). An edit sends
 * only what changes; what is left out stays as it is.
 */
export const invoiceSchema = z.object({
  clientId: z.string(),
  // Empty: no project.
  projectId: z.string().trim().transform(blankToNull).nullable().optional(),
  issueDate: requiredDate('Enter the issue date.'),
  dueDate: requiredDate('Enter the due date.'),
  // Empty: no discount.
  discount: z
    .string()
    .trim()
    .transform((typed, context) => {
      if (typed === '') return 0;
      const minor = moneyToMinor(typed);
      if (minor === null) {
        context.addIssue({ code: 'custom', message: BAD_AMOUNT });
        return z.NEVER;
      }
      return minor;
    })
    .optional(),
  taxRate: percentText().optional(),
  notes: optionalText(2000),
  lines: z
    .array(lineSchema)
    .max(MAX_LINES, `An invoice can have at most ${MAX_LINES} lines.`),
});

export type InvoiceInput = z.input<typeof invoiceSchema>;
export type InvoiceLineInput = InvoiceInput['lines'][number];

export const paymentSchema = z.object({
  date: requiredDate('Enter the date it was paid.'),
  amount: amountText(BAD_AMOUNT, false),
  method: z.enum(PAYMENT_METHODS, { error: 'Choose how it was paid.' }),
  reference: optionalText(100),
  note: optionalText(500),
});

export type PaymentInput = z.input<typeof paymentSchema>;

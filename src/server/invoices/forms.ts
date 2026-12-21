import type { InvoiceInput, PaymentInput } from './schema';

// Turns what a browser form sends into the shapes the service takes. Nothing
// is checked here: the service does that.

const INVOICE_FIELDS = [
  'clientId',
  'projectId',
  'issueDate',
  'dueDate',
  'discount',
  'taxRate',
  'notes',
] as const;

/**
 * The invoice fields on the form, as typed; a field not on the form is left
 * out (an edit then leaves it as it is). The lines travel as one JSON list in
 * `lines`; anything else there is passed on, for the rules to refuse.
 */
export function invoiceFromForm(form: FormData): Partial<InvoiceInput> {
  const input: Record<string, unknown> = {};
  for (const field of INVOICE_FIELDS) {
    const value = form.get(field);
    if (typeof value === 'string') input[field] = value;
  }
  const lines = form.get('lines');
  if (typeof lines === 'string') input.lines = parseLines(lines);
  return input as Partial<InvoiceInput>;
}

function parseLines(typed: string): unknown {
  try {
    return JSON.parse(typed);
  } catch {
    return typed;
  }
}

export function paymentFromForm(form: FormData): PaymentInput {
  const text = (name: string) => {
    const value = form.get(name);
    return typeof value === 'string' ? value : '';
  };
  return {
    date: text('date'),
    amount: text('amount'),
    method: text('method'),
    reference: text('reference'),
    note: text('note'),
  } as PaymentInput;
}

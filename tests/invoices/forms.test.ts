import { expect, it } from 'vitest';
import { invoiceFromForm, paymentFromForm } from '@/server/invoices/forms';

const formOf = (fields: Record<string, string>) => {
  const form = new FormData();
  for (const [name, value] of Object.entries(fields)) form.append(name, value);
  return form;
};

it('the invoice fields on the form are taken as typed, the lines from their JSON', () => {
  const lines = [{ description: 'Design', quantity: '1.5', unitPrice: '1,000' }];
  expect(
    invoiceFromForm(
      formOf({
        clientId: 'c1',
        projectId: '',
        issueDate: '2026-12-01',
        dueDate: '2026-12-15',
        discount: '10',
        taxRate: '7.5',
        notes: 'Thanks',
        lines: JSON.stringify(lines),
        unknown: 'ignored',
      }),
    ),
  ).toEqual({
    clientId: 'c1',
    projectId: '',
    issueDate: '2026-12-01',
    dueDate: '2026-12-15',
    discount: '10',
    taxRate: '7.5',
    notes: 'Thanks',
    lines,
  });
});

it('a field not on the form is left out, so an edit leaves it as it is', () => {
  expect(invoiceFromForm(formOf({ notes: 'Only this' }))).toEqual({ notes: 'Only this' });
});

it('lines that are not a JSON list are passed on for the rules to refuse', () => {
  expect(invoiceFromForm(formOf({ lines: 'not json' }))).toEqual({ lines: 'not json' });
});

it('a payment is taken from its fields as typed', () => {
  expect(
    paymentFromForm(
      formOf({ date: '2026-12-02', amount: '500', method: 'cash', reference: '', note: 'Thanks' }),
    ),
  ).toEqual({ date: '2026-12-02', amount: '500', method: 'cash', reference: '', note: 'Thanks' });
});

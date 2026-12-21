'use client';

import { useId } from 'react';
import { answerOf } from '@/components/ui/answer-of';
import { PillButton, PillLink } from '@/components/ui/pill-button';
import { useSendForm } from '@/components/ui/use-send-form';
import type { Currency } from '@/lib/currency';
import type { Choice } from '@/lib/person-choices';
import { createInvoiceAction } from '@/server/invoices/actions';
import { InvoiceFields, type InvoiceValues, type ProjectChoice } from './invoice-form';

type NewInvoiceFormProps = {
  values: InvoiceValues;
  clients: Choice[];
  projects: ProjectChoice[];
  currency: Currency;
  cancelHref: string;
};

export function NewInvoiceForm({ values, clients, projects, currency, cancelHref }: NewInvoiceFormProps) {
  const formId = useId();
  // When it is created, the server sends the browser on to the new invoice.
  const { submit, pending, refusal, errors } = useSendForm((form) =>
    answerOf(() => createInvoiceAction(form)),
  );

  return (
    <form id={formId} onSubmit={submit} className="flex flex-col gap-4">
      <h1 className="text-2xl font-medium">New invoice</h1>
      {refusal && !refusal.fieldErrors ? (
        <p role="alert" className="text-sm text-danger">
          {refusal.error}
        </p>
      ) : null}
      <InvoiceFields
        formId={formId}
        values={values}
        clients={clients}
        projects={projects}
        currency={currency}
        errors={errors}
      />
      <div className="flex justify-end gap-2">
        <PillLink href={cancelHref}>Cancel</PillLink>
        <PillButton type="submit" variant="primary" disabled={pending}>
          Create invoice
        </PillButton>
      </div>
    </form>
  );
}

'use client';

import { Ban, Banknote, FileDown, Save, Send, Trash } from 'lucide-react';
import Link from 'next/link';
import { useId, useLayoutEffect, useState, type ReactNode } from 'react';
import { answerOf } from '@/components/ui/answer-of';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { IconButton } from '@/components/ui/icon-button';
import { PillAnchor, PillButton } from '@/components/ui/pill-button';
import { useSendForm } from '@/components/ui/use-send-form';
import { formatAmount, type Currency } from '@/lib/currency';
import { formatDate } from '@/lib/dates';
import { formatQuantity } from '@/lib/invoice-math';
import { INVOICE_STATUS_LABELS, INVOICE_STATUS_TONES, isOverdue } from '@/lib/invoice-status';
import { formatMoney } from '@/lib/money';
import { PAYMENT_METHOD_LABELS } from '@/lib/payments';
import { formatPercent } from '@/lib/percent';
import type { Choice } from '@/lib/person-choices';
import {
  deleteInvoiceAction,
  deletePaymentAction,
  markInvoiceSentAction,
  updateInvoiceAction,
  voidInvoiceAction,
} from '@/server/invoices/actions';
import type { InvoiceDetail } from '@/server/invoices/service';
import type { ActionResult } from '@/server/result';
import { InvoiceFields, type Locked, type ProjectChoice } from './invoice-form';
import { PaymentDialog } from './payment-dialog';

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-ink-soft">{label}</dt>
      <dd className="truncate text-sm font-medium">{children}</dd>
    </div>
  );
}

type InvoiceDetailViewProps = {
  invoice: InvoiceDetail;
  clients: Choice[];
  projects: ProjectChoice[];
  currency: Currency;
  today: string;
  /** Whether the PDF has to show some of this invoice's letters as ?. */
  pdfMissesLetters: boolean;
};

export function InvoiceDetailView({
  invoice,
  clients,
  projects,
  currency,
  today,
  pdfMissesLetters,
}: InvoiceDetailViewProps) {
  const formId = useId();
  const unsavedId = useId();
  const [saved, setSaved] = useState(false);
  // Sending, a payment and the PDF all use the saved invoice: while something
  // typed is not saved yet, they wait for it, so nothing typed is lost.
  const [unsaved, setUnsaved] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [paying, setPaying] = useState(false);
  // A page left open stays mounted while hidden: its dialog must not be open on return.
  useLayoutEffect(() => () => setPaying(false), []);

  const hasPayments = invoice.payments.length > 0;
  const locked: Locked =
    invoice.status === 'void' ? 'all' : invoice.status === 'sent' && hasPayments ? 'all-but-notes' : 'nothing';
  const overdue = isOverdue(invoice, today);
  const amount = (minor: number) => formatAmount(minor, currency);
  const details = useSendForm(
    async (form) => {
      const result = await answerOf(() => updateInvoiceAction(invoice.id, form));
      setProblem(result.ok ? null : result.error);
      return result;
    },
    () => {
      setSaved(true);
      setUnsaved(false);
    },
  );
  const changed = () => {
    setSaved(false);
    setUnsaved(true);
  };
  const waits = unsaved ? { disabled: true, 'aria-describedby': unsavedId } : {};

  /** After a confirmation: asks the server, and shows what it answered. */
  async function confirmed(action: () => Promise<ActionResult>) {
    const result = await answerOf(action);
    setProblem(result.ok ? null : result.error);
  }

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        {locked === 'all' ? null : (
          <PillButton
            type="submit"
            form={formId}
            variant="primary"
            icon={Save}
            disabled={details.pending}
          >
            Save
          </PillButton>
        )}
        {invoice.status === 'draft' ? (
          <ConfirmDialog
            trigger={
              <PillButton icon={Send} {...waits}>
                Mark as sent
              </PillButton>
            }
            title="Mark this invoice as sent?"
            description="It gets the next invoice number, which never changes. A sent invoice is never deleted, only voided."
            confirmLabel="Mark as sent"
            onConfirm={() => confirmed(() => markInvoiceSentAction(invoice.id))}
          />
        ) : null}
        {invoice.status === 'sent' && invoice.balance > 0 ? (
          <PillButton icon={Banknote} onClick={() => setPaying(true)} {...waits}>
            Record payment
          </PillButton>
        ) : null}
        {unsaved ? (
          <PillButton icon={FileDown} {...waits}>
            Download PDF
          </PillButton>
        ) : (
          <PillAnchor href={`/invoices/${invoice.id}/pdf`} icon={FileDown} download>
            Download PDF
          </PillAnchor>
        )}
        {invoice.status === 'sent' && !hasPayments ? (
          <ConfirmDialog
            trigger={<PillButton icon={Ban}>Void</PillButton>}
            title="Void this invoice?"
            description="It counts for nothing from now on, and its number stays taken. This cannot be undone."
            confirmLabel="Void invoice"
            tone="danger"
            onConfirm={() => confirmed(() => voidInvoiceAction(invoice.id))}
          />
        ) : null}
        {invoice.status === 'draft' ? (
          <ConfirmDialog
            trigger={<PillButton icon={Trash}>Delete</PillButton>}
            title="Delete this draft?"
            description="The draft and its lines will be removed. This cannot be undone."
            confirmLabel="Delete draft"
            tone="danger"
            onConfirm={() => confirmed(() => deleteInvoiceAction(invoice.id))}
          />
        ) : null}
        {saved && !problem ? (
          <p role="status" className="text-sm text-teal-deep">
            Saved.
          </p>
        ) : null}
      </div>
      {unsaved ? (
        <p id={unsavedId} className="text-sm text-ink-soft">
          You have unsaved changes. Save them before sending, recording a payment or downloading
          the PDF.
        </p>
      ) : null}
      {pdfMissesLetters ? (
        <p className="text-sm text-ink-soft">
          Some letters on this invoice can&apos;t be printed in the PDF, so they show there as ?.
        </p>
      ) : null}
      {problem ? (
        <p role="alert" className="text-sm text-danger">
          {problem}
        </p>
      ) : null}

      <header className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-medium">{invoice.number ?? 'Draft invoice'}</h1>
          <Badge tone={INVOICE_STATUS_TONES[invoice.statusShown]}>
            {INVOICE_STATUS_LABELS[invoice.statusShown]}
          </Badge>
          {overdue ? <Badge tone="danger">Overdue</Badge> : null}
        </div>
        <dl aria-label="Invoice facts" className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Fact label="Client">
            <Link href={`/clients/${invoice.clientId}`} className="underline underline-offset-2">
              {invoice.clientName}
            </Link>
          </Fact>
          <Fact label="Project">
            {invoice.projectId ? (
              <Link href={`/projects/${invoice.projectId}`} className="underline underline-offset-2">
                {invoice.projectName}
              </Link>
            ) : (
              'None'
            )}
          </Fact>
          <Fact label="Issued">{formatDate(invoice.issueDate)}</Fact>
          <Fact label="Due">{formatDate(invoice.dueDate)}</Fact>
        </dl>
        {locked === 'all-but-notes' ? (
          <p className="text-sm text-ink-soft">
            This invoice has payments, so only its notes can change.
          </p>
        ) : null}
      </header>

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <form
          id={formId}
          key={invoice.id + invoice.status + invoice.payments.length}
          onSubmit={details.submit}
          onInput={changed}
        >
          <InvoiceFields
            formId={formId}
            values={{
              clientId: invoice.clientId,
              projectId: invoice.projectId ?? '',
              issueDate: invoice.issueDate,
              dueDate: invoice.dueDate,
              discount: invoice.discount === 0 ? '' : formatMoney(invoice.discount),
              taxRate: invoice.taxRate === 0 ? '' : formatPercent(invoice.taxRate),
              notes: invoice.notes ?? '',
              lines: invoice.lines.map((line) => ({
                description: line.description,
                quantity: formatQuantity(line.quantity),
                unitPrice: formatMoney(line.unitPrice),
              })),
            }}
            clients={clients}
            projects={projects}
            currency={currency}
            errors={details.errors}
            locked={locked}
            paid={invoice.status === 'draft' ? undefined : invoice.paid}
            onLinesChanged={changed}
          />
        </form>

        <section aria-label="Payments">
          <Card title="Payments">
            {invoice.payments.length === 0 ? (
              <p className="text-sm text-ink-soft">
                {invoice.status === 'draft'
                  ? 'Payments are recorded once the invoice is sent.'
                  : 'No payments yet.'}
              </p>
            ) : (
              <ul className="flex flex-col gap-2">
                {invoice.payments.map((payment) => (
                  <li
                    key={payment.id}
                    className="flex items-center gap-3 rounded-2xl bg-panel px-3 py-2 text-sm"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="font-medium tabular-nums">{amount(payment.amount)}</p>
                      <p className="truncate text-xs text-ink-soft">
                        {formatDate(payment.date)} · {PAYMENT_METHOD_LABELS[payment.method]}
                        {payment.reference ? ` · ${payment.reference}` : ''}
                        {payment.note ? ` · ${payment.note}` : ''}
                      </p>
                    </div>
                    <ConfirmDialog
                      trigger={
                        <IconButton
                          icon={Trash}
                          label={`Delete the payment of ${amount(payment.amount)}`}
                        />
                      }
                      title="Delete this payment?"
                      description="Record it again if it was entered wrongly. This cannot be undone."
                      confirmLabel="Delete payment"
                      tone="danger"
                      onConfirm={() => confirmed(() => deletePaymentAction(payment.id))}
                    />
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </section>
      </div>

      {invoice.status === 'sent' ? (
        <PaymentDialog
          invoiceId={invoice.id}
          balance={invoice.balance}
          today={today}
          open={paying}
          onOpenChange={setPaying}
        />
      ) : null}
    </>
  );
}

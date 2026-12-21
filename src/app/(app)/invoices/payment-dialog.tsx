'use client';

import { answerOf } from '@/components/ui/answer-of';
import { Dialog } from '@/components/ui/dialog';
import { SelectField, TextField } from '@/components/ui/fields';
import { PillButton } from '@/components/ui/pill-button';
import { useSendForm } from '@/components/ui/use-send-form';
import { formatMoney } from '@/lib/money';
import { PAYMENT_METHOD_LABELS, PAYMENT_METHODS } from '@/lib/payments';
import { recordPaymentAction } from '@/server/invoices/actions';

type PaymentDialogProps = {
  invoiceId: string;
  /** What is still owed: the amount offered at first. */
  balance: number;
  today: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

export function PaymentDialog({ invoiceId, balance, today, open, onOpenChange }: PaymentDialogProps) {
  return (
    <Dialog title="Record a payment" open={open} onOpenChange={onOpenChange}>
      <PaymentForm
        invoiceId={invoiceId}
        balance={balance}
        today={today}
        onRecorded={() => onOpenChange(false)}
      />
    </Dialog>
  );
}

function PaymentForm({
  invoiceId,
  balance,
  today,
  onRecorded,
}: Omit<PaymentDialogProps, 'open' | 'onOpenChange'> & { onRecorded: () => void }) {
  const { submit, pending, refusal, errors } = useSendForm(
    (form) => answerOf(() => recordPaymentAction(invoiceId, form)),
    onRecorded,
  );

  return (
    <form onSubmit={submit} className="flex flex-col gap-5">
      <div className="grid gap-5 sm:grid-cols-2">
        <TextField
          label="Amount"
          name="amount"
          required
          defaultValue={formatMoney(balance)}
          inputMode="decimal"
          maxLength={20}
          autoComplete="off"
          error={errors.amount}
        />
        <TextField
          label="Date paid"
          name="date"
          type="date"
          required
          defaultValue={today}
          max={today}
          error={errors.date}
        />
      </div>
      <SelectField
        label="Paid by"
        name="method"
        required
        defaultValue="bank_transfer"
        options={PAYMENT_METHODS.map((method) => ({
          value: method,
          label: PAYMENT_METHOD_LABELS[method],
        }))}
        error={errors.method}
      />
      <TextField
        label="Reference"
        name="reference"
        maxLength={100}
        autoComplete="off"
        hint="A transaction or cheque number, say."
        error={errors.reference}
      />
      <TextField label="Note" name="note" maxLength={500} error={errors.note} />
      {refusal && !refusal.fieldErrors ? (
        <p role="alert" className="text-sm text-danger">
          {refusal.error}
        </p>
      ) : null}
      <div className="flex justify-end">
        <PillButton type="submit" variant="primary" disabled={pending}>
          Record payment
        </PillButton>
      </div>
    </form>
  );
}

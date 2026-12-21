// What an invoice is said to be. Only Draft, Sent and Void are kept; Partly
// paid and Paid are worked out from its payments, never set by hand.

export type StoredInvoiceStatus = 'draft' | 'sent' | 'void';

export const INVOICE_STATUSES_SHOWN = ['draft', 'sent', 'partly_paid', 'paid', 'void'] as const;
export type InvoiceStatusShown = (typeof INVOICE_STATUSES_SHOWN)[number];

export const INVOICE_STATUS_LABELS: Record<InvoiceStatusShown, string> = {
  draft: 'Draft',
  sent: 'Sent',
  partly_paid: 'Partly paid',
  paid: 'Paid',
  void: 'Void',
};

export const INVOICE_STATUS_TONES: Record<
  InvoiceStatusShown,
  'neutral' | 'lime' | 'teal' | 'danger'
> = {
  draft: 'neutral',
  sent: 'lime',
  partly_paid: 'lime',
  paid: 'teal',
  void: 'neutral',
};

type Standing = { status: StoredInvoiceStatus; total: number; paid: number };

export function statusShown({ status, total, paid }: Standing): InvoiceStatusShown {
  if (status !== 'sent') return status;
  if (paid <= 0) return 'sent';
  return paid >= total ? 'paid' : 'partly_paid';
}

/** Sent, past its due date, and not fully paid. */
export function isOverdue(
  { status, dueDate, total, paid }: Standing & { dueDate: string },
  today: string,
): boolean {
  return status === 'sent' && paid < total && dueDate < today;
}

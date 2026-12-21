'use server';

import { redirect, RedirectType } from 'next/navigation';
import type { Viewer } from '@/server/auth/viewer';
import { requireViewer } from '@/server/auth/viewer';
import { redrawApp } from '@/server/redraw';
import { runAction, type ActionResult } from '@/server/result';
import { invoiceFromForm, paymentFromForm } from './forms';
import type { InvoiceInput } from './schema';
import {
  createInvoice,
  deleteInvoice,
  deletePayment,
  markInvoiceSent,
  recordPayment,
  updateInvoice,
  voidInvoice,
} from './service';

// What the Invoices screens can ask for. Each one checks again who is
// asking; the service refuses anyone but an admin and checks every value.
// Money shows on Home, the client and the project too, so each change
// redraws the signed-in app.

async function change(work: (viewer: Viewer) => Promise<unknown>): Promise<ActionResult> {
  const viewer = await requireViewer();
  const result = await runAction<undefined>(async () => {
    await work(viewer);
    return undefined;
  });
  redrawApp();
  return result;
}

/** Creates the draft and sends the browser on to it. Comes back only when refused. */
export async function createInvoiceAction(form: FormData): Promise<ActionResult> {
  const viewer = await requireViewer();
  // Whatever is missing is refused by the rules, under its field.
  const input = invoiceFromForm(form) as InvoiceInput;
  const result = await runAction(() => createInvoice(viewer, input));
  if (!result.ok) return result;

  redrawApp();
  redirect(`/invoices/${result.data.id}`, RedirectType.replace);
}

export async function updateInvoiceAction(invoiceId: string, form: FormData): Promise<ActionResult> {
  return change((viewer) => updateInvoice(viewer, invoiceId, invoiceFromForm(form)));
}

/** Deletes a draft and sends the browser back to the list. */
export async function deleteInvoiceAction(invoiceId: string): Promise<ActionResult> {
  const result = await change((viewer) => deleteInvoice(viewer, invoiceId));
  if (!result.ok) return result;

  redirect('/invoices', RedirectType.replace);
}

export async function markInvoiceSentAction(invoiceId: string): Promise<ActionResult> {
  return change((viewer) => markInvoiceSent(viewer, invoiceId));
}

export async function voidInvoiceAction(invoiceId: string): Promise<ActionResult> {
  return change((viewer) => voidInvoice(viewer, invoiceId));
}

export async function recordPaymentAction(invoiceId: string, form: FormData): Promise<ActionResult> {
  return change((viewer) => recordPayment(viewer, invoiceId, paymentFromForm(form)));
}

export async function deletePaymentAction(paymentId: string): Promise<ActionResult> {
  return change((viewer) => deletePayment(viewer, paymentId));
}

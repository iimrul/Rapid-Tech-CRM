import type { Viewer } from '@/server/auth/viewer';
import { createClient } from '@/server/clients/service';
import { createInvoice, type InvoiceInput } from '@/server/invoices/service';
import { createProject } from '@/server/projects/service';
import { runAction } from '@/server/result';
import { resetDb } from '../helpers/db';
import { asViewer } from '../helpers/people';

/** A fresh database with an admin, a member, a client "Acme Trading" and its project. */
export async function moneyWorld() {
  await resetDb();
  const admin: Viewer = await asViewer('admin', 'boss@example.test');
  const member: Viewer = await asViewer('member', 'staff@example.test');
  const acme = (await createClient(admin, { name: 'Acme Trading' })).id;
  const site = (
    await createProject(admin, { name: 'Website', clientId: acme, serviceType: 'web_software' })
  ).id;
  return { admin, member, acme, site };
}

/** An invoice for 1,500.00: two lines, no discount, no tax, issued and due as given. */
export function draftFor(clientId: string, extra: Partial<InvoiceInput> = {}): InvoiceInput {
  return {
    clientId,
    issueDate: '2026-12-01',
    dueDate: '2026-12-15',
    lines: [
      { description: 'Design', quantity: '1', unitPrice: '1,000' },
      { description: 'Hosting', quantity: '2', unitPrice: '250' },
    ],
    ...extra,
  };
}

export async function newDraft(admin: Viewer, clientId: string, extra?: Partial<InvoiceInput>) {
  return (await createInvoice(admin, draftFor(clientId, extra))).id;
}

/** What a refusal says: under which field, or '' when it is not about one field. */
export async function refusal(work: Promise<unknown>): Promise<Record<string, string>> {
  const result = await runAction(() => work);
  if (result.ok) throw new Error('It was accepted.');
  return result.fieldErrors ?? { '': result.error };
}

/** The message of a refusal, wherever it was put. */
export async function refusedWith(work: Promise<unknown>): Promise<string> {
  return Object.values(await refusal(work))[0];
}

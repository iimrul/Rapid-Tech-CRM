'use server';

import { revalidatePath } from 'next/cache';
import { redirect, RedirectType } from 'next/navigation';
import type { Viewer } from '@/server/auth/viewer';
import { requireViewer } from '@/server/auth/viewer';
import { runAction, type ActionResult } from '@/server/result';
import {
  clientChangesFromForm,
  clientFromForm,
  contactFromForm,
  firstContactFromForm,
} from './forms';
import {
  addContact,
  createClient,
  deleteClient,
  makePrimaryContact,
  removeContact,
  setClientStatus,
  updateClient,
  updateContact,
  type ClientStatus,
} from './service';

// What the Clients screens can ask for. Each one checks again who is asking;
// the service checks what may be done and every value (what arrives here is
// whatever a browser chose to send).

// Every clients page shows the list beside whatever is open, so each change
// redraws them all. (With a type, the path is the route's folder, with its
// route group, not the address.)
function redrawClients(): void {
  revalidatePath('/(app)/clients', 'layout');
}

async function change(work: (viewer: Viewer) => Promise<unknown>): Promise<ActionResult> {
  const viewer = await requireViewer();
  const result = await runAction<undefined>(async () => {
    await work(viewer);
    return undefined;
  });
  redrawClients();
  return result;
}

/** Creates the client and sends the browser on to its page. Comes back only when refused. */
export async function createClientAction(form: FormData): Promise<ActionResult> {
  const viewer = await requireViewer();
  const result = await runAction(() =>
    createClient(viewer, { ...clientFromForm(form), firstContact: firstContactFromForm(form) }),
  );
  if (!result.ok) return result;

  redrawClients();
  redirect(`/clients/${result.data.id}`, RedirectType.replace);
}

export async function updateClientAction(clientId: string, form: FormData): Promise<ActionResult> {
  return change((viewer) => updateClient(viewer, clientId, clientChangesFromForm(form)));
}

export async function setClientStatusAction(
  clientId: string,
  status: ClientStatus,
): Promise<ActionResult> {
  return change((viewer) => setClientStatus(viewer, clientId, status));
}

/** Deletes the client (admins only) and sends the browser back to the list. */
export async function deleteClientAction(clientId: string): Promise<ActionResult> {
  const result = await change((viewer) => deleteClient(viewer, clientId));
  if (!result.ok) return result;

  redirect('/clients', RedirectType.replace);
}

export async function addContactAction(clientId: string, form: FormData): Promise<ActionResult> {
  return change((viewer) => addContact(viewer, clientId, contactFromForm(form)));
}

export async function updateContactAction(
  contactId: string,
  form: FormData,
): Promise<ActionResult> {
  return change((viewer) => updateContact(viewer, contactId, contactFromForm(form)));
}

export async function makePrimaryContactAction(contactId: string): Promise<ActionResult> {
  return change((viewer) => makePrimaryContact(viewer, contactId));
}

export async function removeContactAction(contactId: string): Promise<ActionResult> {
  return change((viewer) => removeContact(viewer, contactId));
}

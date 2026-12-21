'use server';

import { redirect, RedirectType } from 'next/navigation';
import type { Viewer } from '@/server/auth/viewer';
import { requireViewer } from '@/server/auth/viewer';
import { redrawApp } from '@/server/redraw';
import { runAction, type ActionResult } from '@/server/result';
import { leadChangesFromForm, leadFromForm, winChoiceFromForm } from './forms';
import {
  changeLeadClient,
  createLead,
  deleteLead,
  markLeadLost,
  setLeadStage,
  updateLead,
  winLead,
  type OpenLeadStage,
} from './service';

// What the Leads screens can ask for. Each one checks again who is asking;
// the service checks what may be done and every value (what arrives here is
// whatever a browser chose to send). A change can show on other sections too
// (Home, search, a client), so each one redraws the signed-in app.

async function change(work: (viewer: Viewer) => Promise<unknown>): Promise<ActionResult> {
  const viewer = await requireViewer();
  const result = await runAction<undefined>(async () => {
    await work(viewer);
    return undefined;
  });
  redrawApp();
  return result;
}

/** Creates the lead and sends the browser on to its page. Comes back only when refused. */
export async function createLeadAction(form: FormData): Promise<ActionResult> {
  const viewer = await requireViewer();
  const result = await runAction(() => createLead(viewer, leadFromForm(form)));
  if (!result.ok) return result;

  redrawApp();
  redirect(`/leads/${result.data.id}`, RedirectType.replace);
}

export async function updateLeadAction(leadId: string, form: FormData): Promise<ActionResult> {
  return change((viewer) => updateLead(viewer, leadId, leadChangesFromForm(form)));
}

export async function setLeadStageAction(
  leadId: string,
  stage: OpenLeadStage,
): Promise<ActionResult> {
  return change((viewer) => setLeadStage(viewer, leadId, stage));
}

export async function markLeadLostAction(leadId: string, form: FormData): Promise<ActionResult> {
  const reason = form.get('reason');
  return change((viewer) => markLeadLost(viewer, leadId, typeof reason === 'string' ? reason : ''));
}

/** Wins the lead into a new or an existing client, and says which client. */
export async function winLeadAction(
  leadId: string,
  form: FormData,
): Promise<ActionResult<{ clientId: string }>> {
  const viewer = await requireViewer();
  const result = await runAction(() => winLead(viewer, leadId, winChoiceFromForm(form)));
  redrawApp();
  return result;
}

/** Links a won lead to another client, new or existing, and says which. */
export async function changeLeadClientAction(
  leadId: string,
  form: FormData,
): Promise<ActionResult<{ clientId: string }>> {
  const viewer = await requireViewer();
  const result = await runAction(() => changeLeadClient(viewer, leadId, winChoiceFromForm(form)));
  redrawApp();
  return result;
}

/** Deletes the lead (admins only) and sends the browser back to the list. */
export async function deleteLeadAction(leadId: string): Promise<ActionResult> {
  const result = await change((viewer) => deleteLead(viewer, leadId));
  if (!result.ok) return result;

  redirect('/leads', RedirectType.replace);
}

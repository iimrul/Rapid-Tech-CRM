'use server';

import { redirect, RedirectType } from 'next/navigation';
import type { Viewer } from '@/server/auth/viewer';
import { requireViewer } from '@/server/auth/viewer';
import { redrawApp } from '@/server/redraw';
import { runAction, type ActionResult } from '@/server/result';
import { projectChangesFromForm, projectFromForm } from './forms';
import {
  createProject,
  deleteProject,
  setProjectStage,
  setProjectStatus,
  updateProject,
  type ProjectStatusChange,
} from './service';

// What the Projects screens can ask for. Each one checks again who is asking;
// the service checks what may be done and every value (what arrives here is
// whatever a browser chose to send). A change can show on other sections too
// (Home, the client, search), so each one redraws the signed-in app.

async function change(work: (viewer: Viewer) => Promise<unknown>): Promise<ActionResult> {
  const viewer = await requireViewer();
  const result = await runAction<undefined>(async () => {
    await work(viewer);
    return undefined;
  });
  redrawApp();
  return result;
}

/** Creates the project and sends the browser on to its page. Comes back only when refused. */
export async function createProjectAction(form: FormData): Promise<ActionResult> {
  const viewer = await requireViewer();
  const result = await runAction(() => createProject(viewer, projectFromForm(form)));
  if (!result.ok) return result;

  redrawApp();
  redirect(`/projects/${result.data.id}`, RedirectType.replace);
}

export async function updateProjectAction(
  projectId: string,
  form: FormData,
): Promise<ActionResult> {
  return change((viewer) => updateProject(viewer, projectId, projectChangesFromForm(form)));
}

export async function setProjectStageAction(
  projectId: string,
  stage: number,
): Promise<ActionResult> {
  return change((viewer) => setProjectStage(viewer, projectId, stage));
}

export async function setProjectStatusAction(
  projectId: string,
  to: ProjectStatusChange,
): Promise<ActionResult> {
  return change((viewer) => setProjectStatus(viewer, projectId, to));
}

/** Deletes the project (admins only) and sends the browser back to the list. */
export async function deleteProjectAction(projectId: string): Promise<ActionResult> {
  const result = await change((viewer) => deleteProject(viewer, projectId));
  if (!result.ok) return result;

  redirect('/projects', RedirectType.replace);
}

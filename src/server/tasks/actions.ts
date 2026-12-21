'use server';

import { redirect, RedirectType } from 'next/navigation';
import type { Viewer } from '@/server/auth/viewer';
import { requireViewer } from '@/server/auth/viewer';
import { redrawApp } from '@/server/redraw';
import { runAction, type ActionResult } from '@/server/result';
import { taskChangesFromForm, taskFromForm } from './forms';
import { completeTask, createTask, deleteTask, reopenTask, updateTask } from './service';

// What the Tasks and My Work screens can ask for. Each one checks again who
// is asking; the service checks what may be done and every value (what
// arrives here is whatever a browser chose to send). A change can show on
// other sections too (Home, the project, the client), so each one redraws the
// signed-in app.

async function change(work: (viewer: Viewer) => Promise<unknown>): Promise<ActionResult> {
  const viewer = await requireViewer();
  const result = await runAction<undefined>(async () => {
    await work(viewer);
    return undefined;
  });
  redrawApp();
  return result;
}

/** Creates the task and sends the browser on to its page. Comes back only when refused. */
export async function createTaskAction(form: FormData): Promise<ActionResult> {
  const viewer = await requireViewer();
  const result = await runAction(() => createTask(viewer, taskFromForm(form)));
  if (!result.ok) return result;

  redrawApp();
  redirect(`/tasks/${result.data.id}`, RedirectType.replace);
}

export async function updateTaskAction(taskId: string, form: FormData): Promise<ActionResult> {
  return change((viewer) => updateTask(viewer, taskId, taskChangesFromForm(form)));
}

export async function completeTaskAction(taskId: string): Promise<ActionResult> {
  return change((viewer) => completeTask(viewer, taskId));
}

export async function reopenTaskAction(taskId: string): Promise<ActionResult> {
  return change((viewer) => reopenTask(viewer, taskId));
}

/**
 * Deletes the task (an admin, or the person who created it) and sends the
 * browser back to the list it was opened from. The list is one of two fixed
 * addresses: anything else a browser sends goes to Tasks.
 */
export async function deleteTaskAction(
  taskId: string,
  backTo: '/tasks' | '/my-work',
): Promise<ActionResult> {
  const result = await change((viewer) => deleteTask(viewer, taskId));
  if (!result.ok) return result;

  redirect(backTo === '/my-work' ? '/my-work' : '/tasks', RedirectType.replace);
}

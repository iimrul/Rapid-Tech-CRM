'use server';

import type { Viewer } from '@/server/auth/viewer';
import { requireViewer } from '@/server/auth/viewer';
import { redrawApp } from '@/server/redraw';
import { runAction, type ActionResult } from '@/server/result';
import { asTarget } from '@/server/targets';
import { addComment, deleteComment, editComment } from './service';

// What a comment thread can ask for. Each checks again who is asking; the
// service checks who may do what. A comment shows on timelines too (Home, the
// project, the client), so each redraws the signed-in app.

async function change(work: (viewer: Viewer) => Promise<unknown>): Promise<ActionResult> {
  const viewer = await requireViewer();
  const result = await runAction<undefined>(async () => {
    await work(viewer);
    return undefined;
  });
  redrawApp();
  return result;
}

const bodyOf = (form: FormData) => ({ body: String(form.get('body') ?? '') });

export async function addCommentAction(
  kind: string,
  id: string,
  form: FormData,
): Promise<ActionResult> {
  return change((viewer) => addComment(viewer, asTarget(kind, id), bodyOf(form)));
}

export async function editCommentAction(commentId: string, form: FormData): Promise<ActionResult> {
  return change((viewer) => editComment(viewer, commentId, bodyOf(form)));
}

export async function deleteCommentAction(commentId: string): Promise<ActionResult> {
  return change((viewer) => deleteComment(viewer, commentId));
}

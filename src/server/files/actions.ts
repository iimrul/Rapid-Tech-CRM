'use server';

import { requireViewer } from '@/server/auth/viewer';
import { redrawApp } from '@/server/redraw';
import { runAction, type ActionResult } from '@/server/result';
import { removeFile } from './service';

// Adding a file goes through /files/upload (a file can be 25 MB, more than an
// action takes); removing one is an action like any other.

export async function removeFileAction(fileId: string): Promise<ActionResult> {
  const viewer = await requireViewer();
  const result = await runAction<undefined>(async () => {
    await removeFile(viewer, fileId);
    return undefined;
  });
  redrawApp();
  return result;
}

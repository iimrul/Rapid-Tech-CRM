'use server';

import { redirect } from 'next/navigation';
import { requireViewer } from '@/server/auth/viewer';
import { redrawApp } from '@/server/redraw';
import { runAction, type ActionResult } from '@/server/result';
import { markAllRead, openNotification } from './service';

// What the bell's page can ask for. Each one checks again who is asking, and
// touches only that person's own notifications.

/** Marks it read and sends the browser to its task. Comes back only when refused. */
export async function openNotificationAction(id: string): Promise<ActionResult> {
  const viewer = await requireViewer();
  const result = await runAction(() => openNotification(viewer, id));
  if (!result.ok) return result;

  redrawApp();
  redirect(`/tasks/${result.data.taskId}`);
}

export async function markAllReadAction(): Promise<ActionResult> {
  const viewer = await requireViewer();
  const result = await runAction<undefined>(async () => {
    await markAllRead(viewer);
    return undefined;
  });
  redrawApp();
  return result;
}

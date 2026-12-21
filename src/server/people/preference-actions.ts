'use server';

import { requireViewer } from '@/server/auth/viewer';
import { redrawApp } from '@/server/redraw';
import { runAction, type ActionResult } from '@/server/result';
import { setMorningEmail } from './preferences';

// What the Profile page can ask for: the signed-in person's own choices.

export async function setMorningEmailAction(on: boolean): Promise<ActionResult> {
  const viewer = await requireViewer();
  const result = await runAction<undefined>(async () => {
    await setMorningEmail(viewer, on === true);
    return undefined;
  });
  redrawApp();
  return result;
}

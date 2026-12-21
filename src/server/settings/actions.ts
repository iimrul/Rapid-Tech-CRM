'use server';

import type { Viewer } from '@/server/auth/viewer';
import { requireViewer } from '@/server/auth/viewer';
import { redrawApp } from '@/server/redraw';
import { runAction, type ActionResult } from '@/server/result';
import { logoFromForm, settingsFromForm } from './forms';
import { removeLogo, setLogo, updateSettings } from './service';

// What the Settings screen can ask for. The service checks that an admin is
// asking and every value. The business name and the time zone show
// elsewhere, so each change redraws the signed-in app.

async function change(work: (viewer: Viewer) => Promise<unknown>): Promise<ActionResult> {
  const viewer = await requireViewer();
  const result = await runAction<undefined>(async () => {
    await work(viewer);
    return undefined;
  });
  redrawApp();
  return result;
}

export async function updateSettingsAction(form: FormData): Promise<ActionResult> {
  return change((viewer) => updateSettings(viewer, settingsFromForm(form)));
}

export async function setLogoAction(form: FormData): Promise<ActionResult> {
  return change(async (viewer) => {
    // No file chosen is refused like a wrong one.
    const file = (await logoFromForm(form)) ?? { type: '', bytes: new Uint8Array() };
    await setLogo(viewer, file);
  });
}

export async function removeLogoAction(): Promise<ActionResult> {
  return change((viewer) => removeLogo(viewer));
}

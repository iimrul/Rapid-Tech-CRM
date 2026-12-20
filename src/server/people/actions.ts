'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import type { Role } from '@/server/auth/viewer';
import { requireAdmin } from '@/server/auth/viewer';
import { runAction, type ActionResult } from '@/server/result';
import {
  addPerson,
  changeRole,
  deactivatePerson,
  reactivatePerson,
  resetPassword,
} from './service';

// What the Team screen can ask for. Each one checks again that the person
// asking is an admin; anyone else gets the not-found page. The service checks
// the values (what arrives here is whatever a browser chose to send).

const idSchema = z.string().min(1).max(100);

const field = (form: FormData, name: string) => String(form.get(name) ?? '');

export async function addPersonAction(form: FormData): Promise<ActionResult> {
  const viewer = await requireAdmin();
  const result = await runAction<undefined>(async () => {
    await addPerson(viewer, {
      name: field(form, 'name'),
      email: field(form, 'email'),
      role: field(form, 'role') as Role,
      temporaryPassword: field(form, 'temporaryPassword'),
    });
    return undefined;
  });
  revalidatePath('/team');
  return result;
}

export async function changeRoleAction(personId: string, role: Role): Promise<ActionResult> {
  const viewer = await requireAdmin();
  const result = await runAction<undefined>(async () => {
    await changeRole(viewer, idSchema.parse(personId), role);
    return undefined;
  });
  revalidatePath('/team');
  return result;
}

export async function deactivatePersonAction(personId: string): Promise<ActionResult> {
  const viewer = await requireAdmin();
  const result = await runAction<undefined>(async () => {
    await deactivatePerson(viewer, idSchema.parse(personId));
    return undefined;
  });
  revalidatePath('/team');
  return result;
}

export async function reactivatePersonAction(personId: string): Promise<ActionResult> {
  const viewer = await requireAdmin();
  const result = await runAction<undefined>(async () => {
    await reactivatePerson(viewer, idSchema.parse(personId));
    return undefined;
  });
  revalidatePath('/team');
  return result;
}

export async function resetPasswordAction(
  personId: string,
  temporaryPassword: string,
): Promise<ActionResult> {
  const viewer = await requireAdmin();
  const result = await runAction<undefined>(async () => {
    await resetPassword(viewer, idSchema.parse(personId), temporaryPassword);
    return undefined;
  });
  revalidatePath('/team');
  return result;
}

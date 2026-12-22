'use server';

import { isAPIError } from 'better-auth/api';
import { refresh } from 'next/cache';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { normalizeEmail, setMustChangePassword } from '@/server/people/accounts';
import { runAction, type ActionResult } from '@/server/result';
import { auth, DEACTIVATED_MESSAGE, MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH } from './auth';
import { addressOf, signInThrottle, TOO_MANY_ATTEMPTS } from './throttle';
import { requirePendingViewer, requireViewer } from './viewer';

const SIGN_IN_FAILED = 'Email or password is incorrect.';
const UNEXPECTED = 'Something went wrong. Please try again.';
/** The longest email an account can have (see people/schema.ts). */
const MAX_EMAIL_LENGTH = 254;

/** `email` is handed back so the form can keep it; `done` means signed in. */
export type SignInState = { error?: string; email?: string; done?: boolean };

export async function signInAction(_prev: SignInState, form: FormData): Promise<SignInState> {
  const email = normalizeEmail(String(form.get('email') ?? ''));
  const password = String(form.get('password') ?? '');
  if (!email || !password) return { error: SIGN_IN_FAILED, email };
  // Longer than any account's email: not looked up, and not kept in the counts
  // below, which would otherwise hold whatever is sent here.
  if (email.length > MAX_EMAIL_LENGTH) return { error: SIGN_IN_FAILED };

  // Too many failures lately, for this email or from this address: the
  // password is not even checked. Otherwise this try is counted as failed
  // before the check, and taken back below unless it was a wrong guess (see
  // throttle.ts).
  const requestHeaders = await headers();
  const address = addressOf(requestHeaders.get('x-forwarded-for'));
  const began = Date.now();
  const wait = signInThrottle.begin(email, address, began);
  if (wait > 0) return { error: TOO_MANY_ATTEMPTS(wait), email };

  try {
    await auth.api.signInEmail({ body: { email, password }, headers: requestHeaders });
  } catch (error) {
    if (isAPIError(error)) {
      // One message for an unknown email and a wrong password alike. The
      // deactivated message is only reached with the right password.
      const deactivated = error.message === DEACTIVATED_MESSAGE;
      if (deactivated) signInThrottle.notAGuess(email, address, began);
      return { error: deactivated ? DEACTIVATED_MESSAGE : SIGN_IN_FAILED, email };
    }
    signInThrottle.notAGuess(email, address, began);
    console.error(error);
    return { error: UNEXPECTED, email };
  }
  signInThrottle.succeeded(email, address, began);

  // The form then loads /home with a full page load, so nothing kept in the
  // browser from an earlier sign-in on this computer survives.
  return { done: true };
}

export async function signOutAction(): Promise<void> {
  try {
    await auth.api.signOut({ headers: await headers() });
  } catch (error) {
    // Already signed out: nothing to do.
    if (!isAPIError(error)) throw error;
  }
}

function refuse(error: string): ActionResult {
  return { ok: false, error };
}

export async function changeOwnPasswordAction(
  _prev: ActionResult | null,
  form: FormData,
): Promise<ActionResult> {
  const viewer = await requirePendingViewer();

  const current = String(form.get('currentPassword') ?? '');
  const next = String(form.get('newPassword') ?? '');
  const confirm = String(form.get('confirmPassword') ?? '');

  if (next !== confirm) return refuse('The two new passwords do not match.');
  if (next.length < MIN_PASSWORD_LENGTH) {
    return refuse(`Use at least ${MIN_PASSWORD_LENGTH} characters.`);
  }
  if (next.length > MAX_PASSWORD_LENGTH) {
    return refuse(`Use at most ${MAX_PASSWORD_LENGTH} characters.`);
  }
  if (next === current) return refuse('Choose a password different from your current one.');

  // The current password is guessed no faster here than at sign-in: a wrong
  // one counts as a failed sign-in for this person's email (see throttle.ts).
  const requestHeaders = await headers();
  const email = normalizeEmail(viewer.email);
  const address = addressOf(requestHeaders.get('x-forwarded-for'));
  const began = Date.now();
  const wait = signInThrottle.begin(email, address, began);
  if (wait > 0) return refuse(TOO_MANY_ATTEMPTS(wait));

  try {
    await auth.api.changePassword({
      body: { currentPassword: current, newPassword: next, revokeOtherSessions: true },
      headers: requestHeaders,
    });
  } catch (error) {
    if (isAPIError(error) && error.body?.code === 'INVALID_PASSWORD') {
      return refuse('Your current password is incorrect.');
    }
    signInThrottle.notAGuess(email, address, began);
    console.error(error);
    return refuse(UNEXPECTED);
  }
  signInThrottle.succeeded(email, address, began);

  await setMustChangePassword(viewer.id, false);

  // Someone who was made to choose a new password goes on into the app.
  if (viewer.mustChangePassword) redirect('/home');
  return { ok: true, data: undefined };
}

const ownNameSchema = z.object({
  name: z.string().trim().min(1, 'Enter your name.').max(100, 'Use at most 100 characters.'),
});

export async function updateOwnNameAction(
  _prev: ActionResult | null,
  form: FormData,
): Promise<ActionResult> {
  return runAction(async () => {
    await requireViewer();
    const { name } = ownNameSchema.parse({ name: String(form.get('name') ?? '') });
    await auth.api.updateUser({ body: { name }, headers: await headers() });

    // The name also sits in the top bar, which pages share: draw it again.
    refresh();
    return undefined;
  });
}

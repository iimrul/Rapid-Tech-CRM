'use client';

import { useActionState, useEffect } from 'react';
import { TextField } from '@/components/ui/fields';
import { PillButton } from '@/components/ui/pill-button';
import { signInAction, type SignInState } from '@/server/auth/actions';

const initialState: SignInState = {};

export function SignInForm() {
  const [state, formAction, pending] = useActionState(signInAction, initialState);

  useEffect(() => {
    // A full page load, not an in-app move: it drops anything this browser
    // tab still holds from whoever was signed in before. `replace` also keeps
    // the sign-in form out of the Back button's history.
    if (state.done) window.location.replace('/home');
  }, [state]);

  return (
    <form action={formAction} className="flex flex-col gap-5">
      <TextField
        label="Email"
        name="email"
        type="email"
        autoComplete="username"
        defaultValue={state.email ?? ''}
        required
      />
      <TextField
        label="Password"
        name="password"
        type="password"
        autoComplete="current-password"
        required
      />
      {state.error ? (
        <p role="alert" className="text-sm text-danger">
          {state.error}
        </p>
      ) : null}
      <PillButton type="submit" variant="primary" disabled={pending || state.done}>
        Sign in
      </PillButton>
    </form>
  );
}

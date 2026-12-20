'use client';

import { useActionState } from 'react';
import { TextField } from '@/components/ui/fields';
import { PillButton } from '@/components/ui/pill-button';
import { changeOwnPasswordAction } from '@/server/auth/actions';

/** Used on the change-password screen and on the Profile page. */
export function ChangePasswordForm() {
  const [state, formAction, pending] = useActionState(changeOwnPasswordAction, null);

  return (
    <form action={formAction} className="flex flex-col gap-5">
      <TextField
        label="Current password"
        name="currentPassword"
        type="password"
        autoComplete="current-password"
        required
      />
      <TextField
        label="New password"
        name="newPassword"
        type="password"
        autoComplete="new-password"
        required
      />
      <TextField
        label="Confirm new password"
        name="confirmPassword"
        type="password"
        autoComplete="new-password"
        required
      />
      {state && !state.ok ? (
        <p role="alert" className="text-sm text-danger">
          {state.error}
        </p>
      ) : null}
      {state?.ok ? (
        <p role="status" className="text-sm text-teal-deep">
          Password changed.
        </p>
      ) : null}
      <div>
        <PillButton type="submit" variant="primary" disabled={pending}>
          Save password
        </PillButton>
      </div>
    </form>
  );
}

'use client';

import { LogOut } from 'lucide-react';
import { useTransition } from 'react';
import { PillButton } from '@/components/ui/pill-button';
import { signOutAction } from '@/server/auth/actions';

/**
 * Ends the session, then loads the sign-in page with a full page load so that
 * nothing the app was showing stays behind in this browser tab (Next.js keeps
 * visited pages alive in the background otherwise). `replace` also means the
 * Back button cannot return to the page that was open.
 */
export async function signOutEverywhere(): Promise<void> {
  await signOutAction();
  window.location.replace('/sign-in');
}

export function SignOutButton() {
  const [pending, startTransition] = useTransition();
  return (
    <PillButton icon={LogOut} disabled={pending} onClick={() => startTransition(signOutEverywhere)}>
      Sign out
    </PillButton>
  );
}

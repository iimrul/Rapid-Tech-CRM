import { Suspense, type ReactNode } from 'react';
import { requireViewer } from '@/server/auth/viewer';

// Everything in this folder is for signed-in people only. Each page also
// calls requireViewer() itself, because a layout and its page render side by
// side and one must never rely on the other's check.

async function SignedIn({ children }: { children: ReactNode }) {
  await requireViewer();
  return children;
}

export default function AppLayout({ children }: LayoutProps<'/'>) {
  return (
    <Suspense fallback={null}>
      <SignedIn>{children}</SignedIn>
    </Suspense>
  );
}

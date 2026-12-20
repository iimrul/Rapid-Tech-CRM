import { Suspense, type ReactNode } from 'react';
import { AppShell } from '@/components/shell/app-shell';
import { requireViewer } from '@/server/auth/viewer';

// Everything in this folder is for signed-in people only. Each page also
// calls requireViewer() itself, because a layout and its page render side by
// side and one must never rely on the other's check.

async function SignedInShell({ children }: { children: ReactNode }) {
  const viewer = await requireViewer();
  return <AppShell viewer={viewer}>{children}</AppShell>;
}

export default function AppLayout({ children }: LayoutProps<'/'>) {
  return (
    <Suspense fallback={null}>
      <SignedInShell>{children}</SignedInShell>
    </Suspense>
  );
}

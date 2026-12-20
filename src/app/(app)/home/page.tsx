import { SignOutButton } from '@/components/shell/sign-out-button';
import { requireViewer } from '@/server/auth/viewer';

export const metadata = { title: 'Home' };

export default async function HomePage() {
  const viewer = await requireViewer();

  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-4 p-4">
      <p className="text-lg">Signed in as {viewer.name}</p>
      <SignOutButton />
    </main>
  );
}

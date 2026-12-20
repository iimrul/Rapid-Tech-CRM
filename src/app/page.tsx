import { redirect } from 'next/navigation';
import { Suspense } from 'react';
import { getViewer } from '@/server/auth/viewer';

/** The front door: on to Home when signed in, to the sign-in screen otherwise. */
async function FrontDoor(): Promise<never> {
  const viewer = await getViewer();
  redirect(viewer ? '/home' : '/sign-in');
}

export default function Page() {
  return (
    <Suspense fallback={null}>
      <FrontDoor />
    </Suspense>
  );
}

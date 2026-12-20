import { headers } from 'next/headers';
import { notFound, redirect } from 'next/navigation';
import { cache } from 'react';
import { auth } from './auth';

export type Role = 'admin' | 'member';

/** The signed-in person, as the rest of the app sees them. */
export type Viewer = {
  id: string;
  name: string;
  email: string;
  role: Role;
  mustChangePassword: boolean;
};

/**
 * The signed-in, active person, or null. The session is read from the
 * database on every request (never from a cached copy), so a deactivated
 * person is refused on their very next page or action.
 */
export const getViewer = cache(async (): Promise<Viewer | null> => {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return null;

  const { user } = session;
  if (!user.active) return null;

  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role === 'admin' ? 'admin' : 'member',
    mustChangePassword: user.mustChangePassword,
  };
});

/** For the change-password screen: signed in, even if a new password is still owed. */
export async function requirePendingViewer(): Promise<Viewer> {
  const viewer = await getViewer();
  if (!viewer) redirect('/sign-in');
  return viewer;
}

/** For every page and action: signed in, active, and not owing a new password. */
export async function requireViewer(): Promise<Viewer> {
  const viewer = await requirePendingViewer();
  if (viewer.mustChangePassword) redirect('/change-password');
  return viewer;
}

/** For admin-only pages: anyone else gets the not-found page. */
export async function requireAdmin(): Promise<Viewer> {
  const viewer = await requireViewer();
  if (viewer.role !== 'admin') notFound();
  return viewer;
}

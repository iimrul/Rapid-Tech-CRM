import { cookies, headers } from 'next/headers';
import { notFound, redirect } from 'next/navigation';
import { cache } from 'react';
import { auth } from './auth';

/**
 * The request's headers, with its cookies as they stand right now.
 *
 * When an action changes a cookie (changing your password swaps the session's
 * for a new one), Next.js draws the page again within the same request. There
 * headers() still carries the cookies the browser sent, while cookies() has
 * the new ones. Reading the old one would find a session that no longer exists
 * and send the person to sign in again.
 */
async function currentHeaders(): Promise<Headers> {
  const current = new Headers(await headers());
  const cookieHeader = (await cookies()).toString();
  if (cookieHeader) current.set('cookie', cookieHeader);
  else current.delete('cookie');
  return current;
}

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
  const session = await auth.api.getSession({ headers: await currentHeaders() });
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

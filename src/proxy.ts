import { getSessionCookie } from 'better-auth/cookies';
import { NextResponse, type NextRequest } from 'next/server';

// A first, cheap check in front of every page: a browser that carries no
// session cookie is sent to the sign-in page before anything is built for it.
//
// This only looks for the cookie; it cannot tell whether the session behind it
// is still good. The real check - the session exists and the person is still
// active - is requireViewer(), which every page and every action runs against
// the database.

// /jobs/daily checks its own secret: a scheduler has no session.
const OPEN_PATHS = new Set(['/sign-in', '/ui-kit', '/jobs/daily']);

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (OPEN_PATHS.has(pathname) || pathname.startsWith('/api/auth/')) return NextResponse.next();
  if (getSessionCookie(request)) return NextResponse.next();
  return NextResponse.redirect(new URL('/sign-in', request.url));
}

export const config = {
  // Every address except the framework's own files (scripts, styles, fonts)
  // and the browser-tab icons, which the sign-in page shows too.
  // The upload address is left out: the proxy would cut a body at 10 MB, and
  // the address checks who is signed in itself.
  matcher: ['/((?!_next/|__nextjs|favicon.ico|icon.png|apple-icon.png|files/upload).*)'],
};

import { getViewer } from '@/server/auth/viewer';
import { countUnread } from '@/server/notifications/service';

const NO_STORE = { 'Cache-Control': 'private, no-store' };

// How many of the signed-in person's notifications are unread: the bell asks
// when the page changes, when the window comes back into view, and every minute.
export async function GET() {
  const viewer = await getViewer();
  if (!viewer || viewer.mustChangePassword) {
    return Response.json({ error: 'Please sign in again.' }, { status: 401, headers: NO_STORE });
  }
  return Response.json({ unread: await countUnread(viewer) }, { headers: NO_STORE });
}

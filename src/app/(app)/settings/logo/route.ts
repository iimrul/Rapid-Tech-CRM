import { getViewer } from '@/server/auth/viewer';
import { readLogo } from '@/server/settings/service';

// The business logo, for the Settings screen. Admins only: anyone else, and
// an address with no logo behind it, gets "not found".
export async function GET(): Promise<Response> {
  const viewer = await getViewer();
  if (!viewer || viewer.role !== 'admin' || viewer.mustChangePassword) {
    return new Response('Not found', { status: 404 });
  }
  const logo = await readLogo(viewer);
  if (!logo) return new Response('Not found', { status: 404 });
  return new Response(new Uint8Array(logo.bytes), {
    headers: {
      'Content-Type': logo.type,
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

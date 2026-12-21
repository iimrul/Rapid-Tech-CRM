import { getViewer } from '@/server/auth/viewer';
import { attachmentHeader } from '@/server/files/names';
import { readFileForDownload } from '@/server/files/service';
import { ForbiddenError, NotFoundError } from '@/server/result';

const NOT_FOUND = () => new Response('Not found', { status: 404 });

// A file, as a download. Only someone signed in and active gets it; anyone
// else, and an address with no file behind it, gets "not found". It is always
// a download, never shown in the browser, whatever is inside.
export async function GET(_request: Request, context: RouteContext<'/files/[id]'>) {
  const viewer = await getViewer();
  if (!viewer || viewer.mustChangePassword) return NOT_FOUND();
  const { id } = await context.params;

  try {
    const file = await readFileForDownload(viewer, id);
    return new Response(new Uint8Array(file.bytes), {
      headers: {
        'Content-Type': 'application/octet-stream',
        'Content-Disposition': attachmentHeader(file.name),
        'Content-Length': String(file.bytes.byteLength),
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy': "default-src 'none'; sandbox",
      },
    });
  } catch (error) {
    if (error instanceof NotFoundError || error instanceof ForbiddenError) return NOT_FOUND();
    throw error;
  }
}

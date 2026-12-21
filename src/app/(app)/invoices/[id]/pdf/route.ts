import { getViewer } from '@/server/auth/viewer';
import { renderInvoicePdf } from '@/server/invoices/pdf';
import { ForbiddenError, NotFoundError } from '@/server/result';

const NOT_FOUND = () => new Response('Not found', { status: 404 });

// The invoice as a PDF download. Admins only: anyone else, and an address
// with no invoice behind it, gets "not found".
export async function GET(_request: Request, context: RouteContext<'/invoices/[id]/pdf'>) {
  const viewer = await getViewer();
  if (!viewer || viewer.role !== 'admin' || viewer.mustChangePassword) return NOT_FOUND();
  const { id } = await context.params;

  try {
    const { filename, bytes } = await renderInvoicePdf(viewer, id);
    return new Response(new Uint8Array(bytes), {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="${filename}"`,
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (error) {
    if (error instanceof NotFoundError || error instanceof ForbiddenError) return NOT_FOUND();
    throw error;
  }
}

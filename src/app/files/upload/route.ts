import { getViewer } from '@/server/auth/viewer';
import { FILE_TOO_BIG, MAX_FILE_BYTES } from '@/server/files/names';
import { addFile } from '@/server/files/service';
import { redrawApp } from '@/server/redraw';
import { runAction } from '@/server/result';
import { asTarget } from '@/server/targets';
import { refuseField } from '@/server/text-rules';

// Adds a file to a lead, client, project or task. A file can be 25 MB, more
// than an action accepts, so it comes here. The proxy leaves this address
// alone (it would cut a body at 10 MB); the checks are all made here, and the
// size before anything is read.

/** Room for the form's own fields and boundaries around the file. */
const FORM_ALLOWANCE = 1_048_576;

const answer = (status: number, body: object) => Response.json(body, { status });

export async function POST(request: Request) {
  // Only from the CRM's own pages: another site's form is refused.
  const origin = request.headers.get('origin');
  const host = request.headers.get('x-forwarded-host') ?? request.headers.get('host');
  if (origin && (origin === 'null' || new URL(origin).host !== host)) {
    return answer(403, { ok: false, error: "You don't have permission to do that." });
  }

  const viewer = await getViewer();
  if (!viewer || viewer.mustChangePassword) {
    return answer(401, { ok: false, error: 'Please sign in again.' });
  }

  const length = Number(request.headers.get('content-length') ?? NaN);
  if (!Number.isFinite(length)) {
    return answer(411, { ok: false, error: 'The file did not arrive. Please try again.' });
  }
  if (length > MAX_FILE_BYTES + FORM_ALLOWANCE) {
    return answer(413, { ok: false, error: FILE_TOO_BIG, fieldErrors: { file: FILE_TOO_BIG } });
  }

  const result = await runAction(async () => {
    const form = await request.formData();
    const target = asTarget(form.get('kind'), form.get('id'));
    const file = form.get('file');
    if (!(file instanceof File) || (file.size === 0 && file.name === '')) {
      refuseField('file', 'Choose a file.');
    }
    return addFile(viewer, target, {
      name: file.name,
      type: file.type,
      bytes: new Uint8Array(await file.arrayBuffer()),
    });
  });
  if (!result.ok) return answer(400, result);
  redrawApp();
  return answer(200, { ok: true });
}

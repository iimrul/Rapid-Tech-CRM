import { beforeEach, expect, it, vi } from 'vitest';
import type { Viewer } from '@/server/auth/viewer';

// The upload address, called as the browser calls it. Only the sign-in check
// and the page redraw stand in for Next; the rest runs for real.
const signedIn = vi.hoisted(() => ({ viewer: null as Viewer | null }));
vi.mock('@/server/auth/viewer', () => ({ getViewer: async () => signedIn.viewer }));
vi.mock('@/server/redraw', () => ({ redrawApp: vi.fn() }));

const { POST } = await import('@/app/files/upload/route');
const { createTask } = await import('@/server/tasks/service');
const { listFiles } = await import('@/server/files/service');
const { resetDb } = await import('../helpers/db');
const { asViewer } = await import('../helpers/people');

const ADDRESS = 'http://crm.test/files/upload';
const LIMIT = 26_214_400 + 1_048_576;

/** A body that fails the test if anything reads it. */
const unread = () =>
  new ReadableStream<Uint8Array>({
    pull() {
      throw new Error('The body was read.');
    },
  });

function send(headers: Record<string, string>, body: BodyInit = unread()): Promise<Response> {
  const init = { method: 'POST', headers: { host: 'crm.test', ...headers }, body, duplex: 'half' };
  return POST(new Request(ADDRESS, init as RequestInit));
}

let task: string;

beforeEach(async () => {
  await resetDb();
  const admin = await asViewer('admin', 'boss@example.test');
  signedIn.viewer = await asViewer('member', 'staff@example.test');
  task = (await createTask(admin, { title: 'Draft the sitemap', assigneeId: admin.id })).id;
});

it('an upload too big, of unknown size, from another site or signed out is refused unread', async () => {
  const tooBig = await send({ 'content-length': String(LIMIT + 1) });
  expect(tooBig.status).toBe(413);
  expect(await tooBig.json()).toEqual(
    expect.objectContaining({ ok: false, error: 'A file can be at most 25 MB.' }),
  );
  expect((await send({})).status).toBe(411);
  expect((await send({ 'content-length': '10', origin: 'https://elsewhere.test' })).status).toBe(
    403,
  );
  signedIn.viewer = null;
  expect((await send({ 'content-length': '10' })).status).toBe(401);
});

it('a file sent from the page is kept on its task', async () => {
  const form = new FormData();
  form.set('kind', 'task');
  form.set('id', task);
  form.set('file', new File(['%PDF- brief'], 'brief.pdf', { type: 'application/pdf' }));
  const encoded = new Response(form);
  const body = new Uint8Array(await encoded.arrayBuffer());
  const answer = await send(
    {
      'content-type': encoded.headers.get('content-type') ?? '',
      'content-length': String(body.byteLength),
      origin: 'http://crm.test',
    },
    body,
  );
  expect(await answer.json()).toEqual({ ok: true });
  const [kept] = await listFiles(signedIn.viewer!, { kind: 'task', id: task });
  expect(kept).toEqual(expect.objectContaining({ name: 'brief.pdf', size: 11 }));
});

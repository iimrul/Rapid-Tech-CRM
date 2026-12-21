import { beforeEach, expect, it, vi } from 'vitest';
import type { Viewer } from '@/server/auth/viewer';

// The download address, called as the browser calls it. Only the sign-in
// check stands in for Next; the rest runs for real.
const signedIn = vi.hoisted(() => ({ viewer: null as Viewer | null }));
vi.mock('@/server/auth/viewer', () => ({ getViewer: async () => signedIn.viewer }));

const { GET } = await import('@/app/files/[id]/route');
const { attachmentHeader } = await import('@/server/files/names');
const { addFile } = await import('@/server/files/service');
const { deactivatePerson } = await import('@/server/people/service');
const { createTask } = await import('@/server/tasks/service');
const { resetDb } = await import('../helpers/db');
const { asViewer } = await import('../helpers/people');

// A page that would run a script if a browser ever showed it.
const NAME = 'Quote "final" প্রস্তাব.html';
const PAGE = '<script>document.title = "shown"</script>';

let admin: Viewer;
let member: Viewer;
let file: string;

beforeEach(async () => {
  await resetDb();
  admin = await asViewer('admin', 'boss@example.test');
  member = await asViewer('member', 'staff@example.test');
  const task = (await createTask(admin, { title: 'Draft the sitemap', assigneeId: member.id })).id;
  const bytes = new TextEncoder().encode(PAGE);
  file = (await addFile(admin, { kind: 'task', id: task }, { name: NAME, type: 'text/html', bytes }))
    .id;
  signedIn.viewer = member;
});

function download(id: string): Promise<Response> {
  return GET(new Request(`http://crm.test/files/${id}`), { params: Promise.resolve({ id }) });
}

it('a file is always a download, never shown in the browser, whatever is inside', async () => {
  const response = await download(file);

  expect(response.status).toBe(200);
  expect(Object.fromEntries(response.headers)).toEqual(
    expect.objectContaining({
      'content-type': 'application/octet-stream',
      'content-disposition': attachmentHeader(NAME),
      'content-length': String(new TextEncoder().encode(PAGE).byteLength),
      'cache-control': 'private, no-store',
      'x-content-type-options': 'nosniff',
      'content-security-policy': "default-src 'none'; sandbox",
    }),
  );
  expect(response.headers.get('content-disposition')).toMatch(/^attachment;/);
  expect(await response.text()).toBe(PAGE);
});

it('anyone not signed in and active, and an address with no file behind it, gets not found', async () => {
  signedIn.viewer = null;
  expect((await download(file)).status).toBe(404);

  signedIn.viewer = { ...member, mustChangePassword: true };
  expect((await download(file)).status).toBe(404);

  signedIn.viewer = member;
  expect((await download('not-a-file')).status).toBe(404);
  expect((await download(crypto.randomUUID())).status).toBe(404);

  // Deactivated, while what the browser holds still says who they were.
  await deactivatePerson(admin, member.id);
  expect((await download(file)).status).toBe(404);
});

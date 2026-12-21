import { beforeEach, expect, it } from 'vitest';
import { listActivity, type ActivityScope } from '@/server/activity/service';
import type { Viewer } from '@/server/auth/viewer';
import { createClient, updateClient } from '@/server/clients/service';
import { ForbiddenError, NotFoundError, RuleError } from '@/server/result';
import { resetDb } from '../helpers/db';
import { asViewer } from '../helpers/people';

let admin: Viewer;
let member: Viewer;

beforeEach(async () => {
  await resetDb();
  admin = await asViewer('admin', 'boss@example.test');
  member = await asViewer('member', 'staff@example.test');
});

const lines = async (scope: ActivityScope) =>
  (await listActivity(member, scope)).map((line) => [line.kind, line.detail]);

it('creating a client writes one line, with who and what', async () => {
  const { id } = await createClient(member, { name: 'Acme Trading' });
  expect(await listActivity(admin, { clientId: id })).toEqual([
    expect.objectContaining({
      kind: 'client_created',
      actorName: member.name,
      clientId: id,
      clientName: 'Acme Trading',
      projectId: null,
      projectName: null,
      taskId: null,
      detail: { name: 'Acme Trading' },
      at: expect.any(Date),
    }),
  ]);
});

it('a change of owner writes a line with both names; a save that leaves the owner alone writes none', async () => {
  const { id } = await createClient(member, { name: 'Acme', ownerId: member.id });
  await updateClient(member, id, { ownerId: admin.id });
  await updateClient(member, id, { ownerId: admin.id, industry: 'Retail' });
  await updateClient(member, id, { industry: 'Wholesale' });
  await updateClient(member, id, { ownerId: null });
  expect(await lines({ clientId: id })).toEqual([
    ['client_owner_changed', { from: admin.name, to: null }],
    ['client_owner_changed', { from: member.name, to: admin.name }],
    ['client_created', { name: 'Acme' }],
  ]);
});

it('a refused change writes nothing', async () => {
  await expect(createClient(member, { name: 'X', ownerId: 'no-such-person' })).rejects.toThrow(
    RuleError,
  );
  const { id } = await createClient(member, { name: 'Acme' });
  await expect(updateClient(member, id, { ownerId: 'no-such-person' })).rejects.toThrow(RuleError);
  expect(await lines('all')).toEqual([['client_created', { name: 'Acme' }]]);
});

it('one client’s timeline has nothing of another’s', async () => {
  const acme = await createClient(member, { name: 'Acme' });
  await createClient(member, { name: 'Bolt' });
  expect(await lines({ clientId: acme.id })).toEqual([['client_created', { name: 'Acme' }]]);
});

it('the whole feed is newest first and can be cut short', async () => {
  for (const name of ['One', 'Two', 'Three']) await createClient(member, { name });
  expect((await listActivity(member, 'all', 2)).map((line) => line.detail.name)).toEqual([
    'Three',
    'Two',
  ]);
  expect(await listActivity(member, 'all', 0)).toHaveLength(1);
  expect(await listActivity(member, 'all', 5000)).toHaveLength(3);
});

it('a malformed id is not found', async () => {
  await expect(listActivity(member, { clientId: 'not-a-uuid' })).rejects.toThrow(NotFoundError);
  await expect(listActivity(member, { projectId: "1' or '1'='1" })).rejects.toThrow(
    NotFoundError,
  );
});

it('nobody who is not signed in reads the timeline', async () => {
  await expect(listActivity(null as unknown as Viewer, 'all')).rejects.toThrow(ForbiddenError);
});

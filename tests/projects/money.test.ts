import { beforeEach, expect, it } from 'vitest';
import { ZodError } from 'zod';
import { pool } from '@/db';
import { listActivity } from '@/server/activity/service';
import type { Viewer } from '@/server/auth/viewer';
import { createClient } from '@/server/clients/service';
import {
  countActiveProjectsByType,
  createProject,
  getProject,
  listProjects,
  listProjectsDueSoon,
  updateProject,
} from '@/server/projects/service';
import { ForbiddenError } from '@/server/result';
import { resetDb } from '../helpers/db';
import { asViewer } from '../helpers/people';

// A project's budget is money: admins only, by every route.

let admin: Viewer;
let member: Viewer;
let acme: string;

beforeEach(async () => {
  await resetDb();
  admin = await asViewer('admin', 'boss@example.test');
  member = await asViewer('member', 'staff@example.test');
  acme = (await createClient(member, { name: 'Acme Trading' })).id;
});

const site = (clientId: string) => ({
  name: 'Website redesign',
  clientId,
  serviceType: 'web_software',
});

// Numbers that would not turn up by chance in an id or a timestamp.
const BUDGET = '8,642,097.53';
const ANY_TRACE = /8[,.]?642[,.]?097|864209753|1[,.]?357[,.]?908|135790864|budget/i;

it('an admin sets, reads and clears a budget, stored in whole minor units', async () => {
  const { id } = await createProject(admin, { ...site(acme), budget: BUDGET });
  expect((await getProject(admin, id)).budget).toBe(864209753);
  expect(
    (await pool.query('select budget from projects where id = $1', [id])).rows[0].budget,
  ).toBe('864209753');

  await expect(updateProject(admin, id, { budget: '12.345' })).rejects.toThrow(ZodError);
  await expect(updateProject(admin, id, { budget: '-5' })).rejects.toThrow(ZodError);
  await expect(updateProject(admin, id, { budget: 'abc' })).rejects.toThrow(
    'Enter an amount, like 1500 or 1,500.50.',
  );
  await expect(updateProject(admin, id, { budget: '100,000,000,000' })).rejects.toThrow(ZodError);
  expect((await getProject(admin, id)).budget).toBe(864209753);

  await updateProject(admin, id, { name: 'Renamed' });
  expect((await getProject(admin, id)).budget).toBe(864209753);
  await updateProject(admin, id, { budget: ' 1500 ' });
  expect((await getProject(admin, id)).budget).toBe(150000);
  await updateProject(admin, id, { budget: '0.29' });
  expect((await getProject(admin, id)).budget).toBe(29);
  await updateProject(admin, id, { budget: '' });
  expect((await getProject(admin, id)).budget).toBeNull();
});

it('a member’s project has no budget field at all', async () => {
  const { id } = await createProject(admin, { ...site(acme), budget: BUDGET });
  const seen = await getProject(member, id);
  expect('budget' in seen).toBe(false);
  expect(JSON.stringify(seen)).not.toMatch(ANY_TRACE);
});

it('a member cannot set, change or clear a budget, even by sending the field', async () => {
  await expect(createProject(member, { ...site(acme), budget: '100' })).rejects.toThrow(
    ForbiddenError,
  );
  await expect(createProject(member, { ...site(acme), budget: '' })).rejects.toThrow(
    ForbiddenError,
  );
  expect(await listProjects(admin, { status: 'all' })).toEqual([]);

  const { id } = await createProject(admin, { ...site(acme), budget: BUDGET });
  for (const budget of ['1', '', '   ', 'abc']) {
    await expect(updateProject(member, id, { name: 'Sneaky', budget }), budget).rejects.toThrow(
      ForbiddenError,
    );
  }
  await updateProject(member, id, { name: 'Renamed by a member' });
  expect(await getProject(admin, id)).toMatchObject({
    name: 'Renamed by a member',
    budget: 864209753,
  });
});

it('no list and no timeline line carries a budget, for anyone', async () => {
  const { id } = await createProject(admin, {
    ...site(acme),
    budget: BUDGET,
    dueDate: '2026-12-25',
  });
  await updateProject(admin, id, { budget: '1,357,908.64' });
  for (const viewer of [admin, member]) {
    const everything = [
      await listProjects(viewer, { status: 'all' }),
      await listProjectsDueSoon(viewer, '2026-12-21'),
      await countActiveProjectsByType(viewer),
      await listActivity(viewer, 'all'),
      await listActivity(viewer, { projectId: id }),
    ];
    expect(JSON.stringify(everything)).not.toMatch(ANY_TRACE);
  }
});

import { beforeEach, expect, it } from 'vitest';
import { pool } from '@/db';
import { resetDb } from '../helpers/db';

// The database keeps these rules about leads whatever the code above it does.

let ids: { user: string; client: string; project: string; lead: string };

const idOf = async (text: string, values: unknown[]): Promise<string> =>
  (await pool.query<{ id: string }>(`${text} returning id`, values)).rows[0].id;

const count = async (table: string): Promise<number> =>
  (await pool.query<{ n: number }>(`select count(*)::int as n from ${table}`)).rows[0].n;

beforeEach(async () => {
  await resetDb();
  const user = await idOf('insert into "user" (id, name, email) values ($1, $2, $3)', [
    'person-1',
    'Ada',
    'ada@example.test',
  ]);
  const client = await idOf('insert into clients (name, created_by_id) values ($1, $2)', [
    'Acme',
    user,
  ]);
  const project = await idOf(
    "insert into projects (name, client_id, service_type, created_by_id) values ($1, $2, 'web_software', $3)",
    ['Website', client, user],
  );
  const lead = await idOf(
    'insert into leads (contact_name, company, client_id, created_by_id) values ($1, $2, $3, $4)',
    ['Sara Khan', 'Acme', client, user],
  );
  ids = { user, client, project, lead };
});

it('a new lead starts at New, with no services and no value', async () => {
  const lead = await pool.query(
    'select stage, services::text[] as services, estimated_value from leads',
  );
  expect(lead.rows).toEqual([{ stage: 'new', services: [], estimated_value: null }]);
});

it('a task can be linked to a lead, but not to a lead and a project', async () => {
  await idOf(
    'insert into tasks (title, assignee_id, created_by_id, lead_id) values ($1, $2, $2, $3)',
    ['Call back', ids.user, ids.lead],
  );
  await expect(
    pool.query(
      'insert into tasks (title, assignee_id, created_by_id, lead_id, project_id) values ($1, $2, $2, $3, $4)',
      ['Both', ids.user, ids.lead, ids.project],
    ),
  ).rejects.toThrow(/tasks_one_link/);
});

it('deleting a lead deletes its tasks and its timeline lines', async () => {
  await idOf(
    'insert into tasks (title, assignee_id, created_by_id, lead_id) values ($1, $2, $2, $3)',
    ['Call back', ids.user, ids.lead],
  );
  await idOf("insert into activity (kind, actor_id, lead_id) values ('lead_created', $1, $2)", [
    ids.user,
    ids.lead,
  ]);
  await pool.query('delete from leads where id = $1', [ids.lead]);
  expect(await count('tasks')).toBe(0);
  expect(await count('activity')).toBe(0);
});

it('deleting a client keeps the lead that was won into it, without the link', async () => {
  await pool.query('delete from projects');
  await pool.query('delete from clients where id = $1', [ids.client]);
  const lead = await pool.query('select client_id from leads where id = $1', [ids.lead]);
  expect(lead.rows).toEqual([{ client_id: null }]);
});

it('a negative estimated value is refused by the database', async () => {
  await expect(
    pool.query('update leads set estimated_value = -1 where id = $1', [ids.lead]),
  ).rejects.toThrow(/leads_value_not_negative/);
});

it("a lead's services hold any of the three kinds of work", async () => {
  await pool.query("update leads set services = '{web_software,it_support}' where id = $1", [
    ids.lead,
  ]);
  const lead = await pool.query('select services::text[] as services from leads where id = $1', [
    ids.lead,
  ]);
  expect(lead.rows).toEqual([{ services: ['web_software', 'it_support'] }]);
  await expect(
    pool.query("update leads set services = '{catering}' where id = $1", [ids.lead]),
  ).rejects.toThrow();
});

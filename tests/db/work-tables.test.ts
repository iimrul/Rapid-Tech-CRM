import { beforeEach, expect, it } from 'vitest';
import { pool } from '@/db';
import { resetDb } from '../helpers/db';

// The database refuses these whatever the code above it does.

let ids: { user: string; client: string; project: string; task: string };

const idOf = async (text: string, values: unknown[]): Promise<string> =>
  (await pool.query<{ id: string }>(`${text} returning id`, values)).rows[0].id;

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
  const task = await idOf(
    'insert into tasks (title, assignee_id, created_by_id, project_id) values ($1, $2, $2, $3)',
    ['Draft the pages', user, project],
  );
  ids = { user, client, project, task };
});

it('a new project starts at the first stage, active; a new task starts to do, medium', async () => {
  const project = await pool.query('select stage, status, budget from projects');
  expect(project.rows).toEqual([{ stage: 0, status: 'active', budget: null }]);
  const task = await pool.query('select status, priority, completed_at from tasks');
  expect(task.rows).toEqual([{ status: 'todo', priority: 'medium', completed_at: null }]);
});

it('a task cannot be linked to a project and a client at once', async () => {
  await expect(
    pool.query(
      'insert into tasks (title, assignee_id, created_by_id, project_id, client_id) values ($1, $2, $2, $3, $4)',
      ['Both', ids.user, ids.project, ids.client],
    ),
  ).rejects.toThrow(/tasks_one_link/);
});

it('a stage outside 0 to 4 and a negative budget are refused', async () => {
  await expect(
    pool.query('update projects set stage = 5 where id = $1', [ids.project]),
  ).rejects.toThrow();
  await expect(
    pool.query('update projects set stage = -1 where id = $1', [ids.project]),
  ).rejects.toThrow();
  await expect(
    pool.query('update projects set budget = -1 where id = $1', [ids.project]),
  ).rejects.toThrow();
});

it('a client cannot be removed from under its projects', async () => {
  await expect(pool.query('delete from clients where id = $1', [ids.client])).rejects.toThrow(
    /foreign key/,
  );
});

it('removing a project takes its tasks and its timeline lines; removing a task keeps its lines', async () => {
  await pool.query(
    "insert into activity (kind, actor_id, project_id, task_id, detail) values ('task_added', $1, $2, $3, '{}')",
    [ids.user, ids.project, ids.task],
  );
  await pool.query('delete from tasks where id = $1', [ids.task]);
  expect((await pool.query('select task_id from activity')).rows).toEqual([{ task_id: null }]);

  await pool.query(
    'insert into tasks (title, assignee_id, created_by_id, project_id) values ($1, $2, $2, $3)',
    ['Another', ids.user, ids.project],
  );
  await pool.query('delete from projects where id = $1', [ids.project]);
  expect((await pool.query('select count(*)::int as n from activity')).rows[0].n).toBe(0);
  expect((await pool.query('select count(*)::int as n from tasks')).rows[0].n).toBe(0);
});

it('two lines written in one transaction are stamped apart, so they keep their order', async () => {
  const connection = await pool.connect();
  try {
    await connection.query('begin');
    for (const title of ['first', 'second']) {
      await connection.query(
        "insert into activity (kind, actor_id, detail) values ('task_added', $1, $2)",
        [ids.user, JSON.stringify({ title })],
      );
    }
    await connection.query('commit');
  } finally {
    connection.release();
  }
  const { rows } = await pool.query(
    "select detail->>'title' as title from activity order by created_at",
  );
  expect(rows.map((row) => row.title)).toEqual(['first', 'second']);
  const stamps = await pool.query('select count(distinct created_at)::int as n from activity');
  expect(stamps.rows[0].n).toBe(2);
});

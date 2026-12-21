import { beforeEach, expect, it } from 'vitest';
import type { Viewer } from '@/server/auth/viewer';
import { createClient, setClientStatus } from '@/server/clients/service';
import { createProject, setProjectStage } from '@/server/projects/service';
import { ForbiddenError } from '@/server/result';
import { SEARCH_LIMIT, searchEverything, type SearchGroup } from '@/server/search/service';
import { completeTask, createTask, listTasks } from '@/server/tasks/service';
import { resetDb } from '../helpers/db';
import { asViewer } from '../helpers/people';

let member: Viewer;
/** The id of the client "Acme Trading", whose contact is "Nadia Islam". */
let acme: string;
/** The id of the project "Acme website", for Acme. */
let site: string;

beforeEach(async () => {
  await resetDb();
  member = await asViewer('member', 'staff@example.test');
  acme = (
    await createClient(member, { name: 'Acme Trading', firstContact: { name: 'Nadia Islam' } })
  ).id;
  site = (
    await createProject(member, {
      name: 'Acme website',
      clientId: acme,
      serviceType: 'web_software',
    })
  ).id;
  await createTask(member, {
    title: 'Call Acme about hosting',
    assigneeId: member.id,
    projectId: site,
  });
  await createTask(member, { title: 'Tidy the drive', assigneeId: member.id });
});

const titles = (group: SearchGroup) => group.hits.map((hit) => hit.title);

it('finds clients, contacts, projects and tasks, grouped by kind', async () => {
  const found = await searchEverything(member, 'acme');
  expect(titles(found.clients)).toEqual(['Acme Trading']);
  expect(titles(found.contacts)).toEqual([]);
  expect(titles(found.projects)).toEqual(['Acme website']);
  expect(titles(found.tasks)).toEqual(['Call Acme about hosting']);
  expect(titles((await searchEverything(member, 'NADIA')).contacts)).toEqual(['Nadia Islam']);
});

it('a hit says where it leads and what it belongs to', async () => {
  const { contacts } = await searchEverything(member, 'nadia');
  expect(contacts.hits[0]).toEqual({
    id: expect.any(String),
    title: 'Nadia Islam',
    subtitle: 'Acme Trading',
    href: `/clients/${acme}`,
  });
  const { clients, projects, tasks } = await searchEverything(member, 'i');
  expect(clients.hits[0]).toEqual({
    id: acme,
    title: 'Acme Trading',
    subtitle: null,
    href: `/clients/${acme}`,
  });
  expect(projects.hits[0]).toEqual({
    id: site,
    title: 'Acme website',
    subtitle: 'Acme Trading',
    href: `/projects/${site}`,
  });
  expect(tasks.hits.map((hit) => [hit.title, hit.subtitle])).toEqual([
    ['Call Acme about hosting', 'Acme website'],
    ['Tidy the drive', 'General task'],
  ]);
  expect(tasks.hits[0].href).toMatch(/^\/tasks\/[0-9a-f-]{36}$/);
});

it('a task linked straight to a client says so', async () => {
  await createTask(member, { title: 'Renewal call', assigneeId: member.id, clientId: acme });
  const { tasks } = await searchEverything(member, 'renewal');
  expect(tasks.hits.map((hit) => [hit.title, hit.subtitle])).toEqual([
    ['Renewal call', 'Acme Trading'],
  ]);
});

it('a hit carries nothing but its id, two lines of text and an address', async () => {
  const found = await searchEverything(member, 'a');
  const hits = Object.values(found).flatMap((group) => group.hits);
  expect(hits.length).toBeGreaterThan(3);
  for (const hit of hits) {
    expect(Object.keys(hit).sort()).toEqual(['href', 'id', 'subtitle', 'title']);
  }
});

it('finds what is inactive, finished or done as well', async () => {
  await setClientStatus(member, acme, 'inactive');
  await setProjectStage(member, site, 4);
  for (const task of await listTasks(member)) await completeTask(member, task.id);
  expect((await searchEverything(member, 'acme')).clients.hits[0].subtitle).toBe('Inactive');
  expect(titles((await searchEverything(member, 'website')).projects)).toEqual(['Acme website']);
  expect(titles((await searchEverything(member, 'drive')).tasks)).toEqual(['Tidy the drive']);
});

it('a blank search finds nothing, and % _ and \\ are plain text', async () => {
  for (const query of ['', '   ', '%', '_', '\\']) {
    const found = await searchEverything(member, query);
    expect(
      Object.values(found).flatMap((group) => group.hits),
      query,
    ).toEqual([]);
  }
  await createClient(member, { name: '100% Cotton' });
  expect(titles((await searchEverything(member, '100%')).clients)).toEqual(['100% Cotton']);
});

it('shows at most eight of a kind, by name, and says when there are more', async () => {
  for (let n = 9; n >= 1; n -= 1) await createClient(member, { name: `Zed Works ${n}` });
  const { clients } = await searchEverything(member, 'zed works');
  expect(clients.hits).toHaveLength(SEARCH_LIMIT);
  expect(SEARCH_LIMIT).toBe(8);
  expect(titles(clients)).toEqual([1, 2, 3, 4, 5, 6, 7, 8].map((n) => `Zed Works ${n}`));
  expect(clients.more).toBe(true);
  expect((await searchEverything(member, 'acme')).clients.more).toBe(false);
});

it('an over-long search is cut, not refused', async () => {
  await expect(searchEverything(member, 'x'.repeat(5000))).resolves.toBeDefined();
});

it('search needs someone signed in', async () => {
  const nobody = null as unknown as Viewer;
  await expect(searchEverything(nobody, 'acme')).rejects.toThrow(ForbiddenError);
});

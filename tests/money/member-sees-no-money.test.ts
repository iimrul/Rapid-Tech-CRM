import { beforeEach, expect, it } from 'vitest';
import { addDays } from '@/lib/dates';
import * as activityService from '@/server/activity/service';
import type { Viewer } from '@/server/auth/viewer';
import * as clientsService from '@/server/clients/service';
import * as peopleService from '@/server/people/service';
import * as projectsService from '@/server/projects/service';
import * as searchService from '@/server/search/service';
import * as tasksService from '@/server/tasks/service';
import { businessToday } from '@/server/today';
import { resetDb } from '../helpers/db';
import { asViewer } from '../helpers/people';

// Money is for admins only. This sweep asks, as a member, for everything a
// member's pages can ask for, and looks through all of it for the budget.
// (That a member cannot set a budget is in tests/projects/money.test.ts.)

const { listActivity } = activityService;
const { createClient, getClient, getClientCounts, listClients } = clientsService;
const { listPeople } = peopleService;
const {
  countActiveProjectsByType,
  createProject,
  getProject,
  listProjects,
  listProjectsDueSoon,
  setProjectStage,
  updateProject,
} = projectsService;
const { searchEverything } = searchService;
const { completeTask, createTask, getTask, listTasks } = tasksService;

// Numbers that would not turn up by chance in an id or a timestamp, written
// every way an amount can be written, and the field's own name.
const TRACE = /8[,.]?642[,.]?097|864209753|1[,.]?357[,.]?908|135790864|budget/i;

/** Every function that reads. Each is called in the sweep below. */
const SWEPT = [
  'listClients',
  'getClient',
  'getClientCounts',
  'listPeople',
  'listProjects',
  'getProject',
  'countActiveProjectsByType',
  'listProjectsDueSoon',
  'listTasks',
  'getTask',
  'listActivity',
  'searchEverything',
];

/** Every function that changes something. They answer with an id or with nothing. */
const CHANGES = [
  'createClient',
  'updateClient',
  'setClientStatus',
  'deleteClient',
  'addContact',
  'updateContact',
  'makePrimaryContact',
  'removeContact',
  'addPerson',
  'changeRole',
  'deactivatePerson',
  'reactivatePerson',
  'resetPassword',
  'createProject',
  'updateProject',
  'setProjectStage',
  'setProjectStatus',
  'deleteProject',
  'createTask',
  'updateTask',
  'completeTask',
  'reopenTask',
  'deleteTask',
];

let admin: Viewer;
let member: Viewer;
/** The id of the client "Acme Trading". */
let acme: string;
/** The id of the project "Website redesign", whose budget is 8,642,097.53. */
let site: string;
/** The id of a finished task on that project. */
let task: string;
let today: string;

beforeEach(async () => {
  await resetDb();
  admin = await asViewer('admin', 'boss@example.test');
  member = await asViewer('member', 'staff@example.test');
  today = businessToday();

  // Everything is set up by the admin, the way money gets into the app, and
  // changed in every way that writes a timeline line.
  acme = (
    await createClient(admin, { name: 'Acme Trading', firstContact: { name: 'Nadia Islam' } })
  ).id;
  site = (
    await createProject(admin, {
      name: 'Website redesign',
      clientId: acme,
      serviceType: 'web_software',
      dueDate: addDays(today, 4),
      budget: '8,642,097.53',
    })
  ).id;
  await setProjectStage(admin, site, 1);
  await updateProject(admin, site, { ownerId: member.id });
  await updateProject(admin, site, { budget: '1,357,908.64' });
  await updateProject(admin, site, { budget: '8,642,097.53' });
  task = (
    await createTask(admin, { title: 'Draft the sitemap', assigneeId: member.id, projectId: site })
  ).id;
  await completeTask(admin, task);
});

it('nothing a member can ask for carries the budget', async () => {
  const answers = {
    listClients: await listClients(member, { status: 'all' }),
    getClient: await getClient(member, acme),
    getClientCounts: await getClientCounts(member, acme),
    listPeople: await listPeople(member),
    listProjects: [
      await listProjects(member, { status: 'all' }),
      await listProjects(member, { status: 'all', search: 'website' }),
      await listProjects(member, { clientId: acme }),
    ],
    getProject: await getProject(member, site),
    countActiveProjectsByType: await countActiveProjectsByType(member),
    listProjectsDueSoon: await listProjectsDueSoon(member, today),
    listTasks: [
      await listTasks(member, { status: 'all' }),
      await listTasks(member, { projectId: site, status: 'all' }),
      await listTasks(member, { clientId: acme, status: 'all' }),
    ],
    getTask: await getTask(member, task),
    listActivity: [
      await listActivity(member, 'all', 200),
      await listActivity(member, { projectId: site }),
      await listActivity(member, { clientId: acme }),
    ],
    searchEverything: [
      await searchEverything(member, 'website'),
      await searchEverything(member, '8642097'),
      await searchEverything(member, '8,642,097.53'),
      await searchEverything(member, 'budget'),
    ],
  };
  expect(Object.keys(answers).sort()).toEqual([...SWEPT].sort());

  // The sweep looked at something: the project is in every answer it belongs in.
  expect(answers.listProjects[0]).toHaveLength(1);
  expect(answers.listProjectsDueSoon).toHaveLength(1);
  expect(answers.listActivity[1].length).toBeGreaterThanOrEqual(5);
  expect(answers.searchEverything[0].projects.hits).toHaveLength(1);

  for (const [name, answer] of Object.entries(answers)) {
    expect(JSON.stringify(answer), name).not.toMatch(TRACE);
  }

  // It is there for the admin, so the sweep is not looking for nothing.
  expect((await getProject(admin, site)).budget).toBe(864209753);
  expect(JSON.stringify(await getProject(admin, site))).toMatch(TRACE);
});

it('every service function is either swept above or one that changes things', () => {
  // A read added later must be added to the sweep before this passes again.
  const modules = [
    clientsService,
    peopleService,
    projectsService,
    tasksService,
    activityService,
    searchService,
  ];
  const exported = modules.flatMap((module) =>
    Object.entries(module)
      .filter(([, value]) => typeof value === 'function')
      .map(([name]) => name),
  );
  expect(exported.sort()).toEqual([...SWEPT, ...CHANGES].sort());
});

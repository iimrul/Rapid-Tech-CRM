import { beforeEach, expect, it } from 'vitest';
import { addDays } from '@/lib/dates';
import * as activityService from '@/server/activity/service';
import * as analyticsService from '@/server/analytics/service';
import type { Viewer } from '@/server/auth/viewer';
import * as clientsService from '@/server/clients/service';
import * as commentsService from '@/server/comments/service';
import * as filesService from '@/server/files/service';
import * as pdfService from '@/server/invoices/pdf';
import * as invoicesService from '@/server/invoices/service';
import * as totalsService from '@/server/invoices/totals';
import * as leadsService from '@/server/leads/service';
import * as notificationsService from '@/server/notifications/service';
import * as preferencesService from '@/server/people/preferences';
import * as peopleService from '@/server/people/service';
import * as projectsService from '@/server/projects/service';
import { ForbiddenError } from '@/server/result';
import * as searchService from '@/server/search/service';
import * as settingsService from '@/server/settings/service';
import * as tasksService from '@/server/tasks/service';
import { businessTimeZone, businessToday } from '@/server/today';
import { resetDb } from '../helpers/db';
import { asViewer } from '../helpers/people';

// Money is for admins only. This sweep asks, as a member, for everything a
// member's pages can ask for, and looks through all of it for the budget, the
// estimated value and any trace of an invoice or a payment; and checks that
// every read of money refuses a member.
// (That a member cannot set a budget is in tests/projects/money.test.ts.)

const { listActivity } = activityService;
const { countFinishedTasks, moneyFigures, teamFigures, workFigures } = analyticsService;
const { createClient, getClient, getClientCounts, listClients } = clientsService;
const { addComment, listComments } = commentsService;
const { addFile, listFiles, readFileForDownload } = filesService;
const { countUnread, listNotifications } = notificationsService;
const { getMorningEmail } = preferencesService;
const { listPeople } = peopleService;
const {
  countOpenLeadsByStage,
  createLead,
  getLead,
  listLeads,
  listLeadsAddedSince,
  markLeadLost,
  setLeadStage,
  updateLead,
} = leadsService;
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
const { createInvoice, getInvoice, listInvoices, markInvoiceSent, recordPayment } =
  invoicesService;
const { moneyTotals, receivedIn, receivedThisMonth } = totalsService;
const { getSettings, readLogo } = settingsService;
const { renderInvoicePdf } = pdfService;

// Numbers that would not turn up by chance in an id or a timestamp, written
// every way an amount can be written, the fields' own names, an invoice's
// number and the kinds of the timeline's money lines.
const TRACE =
  /8[,.]?642[,.]?097|864209753|1[,.]?357[,.]?908|135790864|budget|estimated|INV-\d|invoice_|payment_/i;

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
  'listLeads',
  'getLead',
  'countOpenLeadsByStage',
  'listLeadsAddedSince',
  'listComments',
  'listFiles',
  'readFileForDownload',
  'listNotifications',
  'countUnread',
  'getMorningEmail',
  'countFinishedTasks',
  'workFigures',
  'teamFigures',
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
  'createLead',
  'updateLead',
  'setLeadStage',
  'markLeadLost',
  'winLead',
  'changeLeadClient',
  'deleteLead',
  'createInvoice',
  'updateInvoice',
  'deleteInvoice',
  'markInvoiceSent',
  'voidInvoice',
  'recordPayment',
  'deletePayment',
  'updateSettings',
  'setLogo',
  'removeLogo',
  'addComment',
  'editComment',
  'deleteComment',
  'addFile',
  'removeFile',
  'openNotification',
  'markAllRead',
  'setMorningEmail',
];

/** Helpers other services call inside their own work. They take no person and answer no one. */
const INTERNAL = ['storedFilesUnder', 'removeStoredFiles'];

/** Every function that reads money. Each refuses a member: see the sweep below. */
const REFUSED = [
  'listInvoices',
  'getInvoice',
  'moneyTotals',
  'receivedThisMonth',
  'receivedIn',
  'moneyFigures',
  'getSettings',
  'readLogo',
  'renderInvoicePdf',
];

let admin: Viewer;
let member: Viewer;
/** The id of the client "Acme Trading". */
let acme: string;
/** The id of the project "Website redesign", whose budget is 8,642,097.53. */
let site: string;
/** The id of a finished task on that project. */
let task: string;
/** The id of the lead "Bright Bakery", worth 8,642,097.53. */
let lead: string;
/** The id of a lost lead with the same value. */
let lostLead: string;
/** The id of INV-{year}-0001: 8,642,097.53, with 1,357,908.64 paid. */
let invoice: string;
/** The id of a file the admin attached to the project. */
let brief: string;
let today: string;

beforeEach(async () => {
  await resetDb();
  admin = await asViewer('admin', 'boss@example.test');
  member = await asViewer('member', 'staff@example.test');
  today = await businessToday();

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

  lead = (
    await createLead(admin, {
      contactName: 'Sara Khan',
      company: 'Bright Bakery',
      estimatedValue: '8,642,097.53',
    })
  ).id;
  await setLeadStage(admin, lead, 'contacted');
  await updateLead(admin, lead, { ownerId: member.id, estimatedValue: '1,357,908.64' });
  await updateLead(admin, lead, { estimatedValue: '8,642,097.53' });
  lostLead = (await createLead(admin, { contactName: 'Omar', estimatedValue: '8642097.53' })).id;
  await markLeadLost(admin, lostLead, 'Went elsewhere');

  // Billed for the same amount, sent and part paid: each step writes a
  // timeline line on the client and the project, for admins only.
  invoice = (
    await createInvoice(admin, {
      clientId: acme,
      projectId: site,
      issueDate: today,
      dueDate: addDays(today, 14),
      lines: [{ description: 'Website build', quantity: '1', unitPrice: '8,642,097.53' }],
    })
  ).id;
  // A prefix nothing else here has: wherever the invoice's number turns up,
  // TRACE finds it by its INV-.
  await settingsService.updateSettings(admin, { invoicePrefix: 'INV-' });
  await markInvoiceSent(admin, invoice);
  await recordPayment(admin, invoice, {
    date: today,
    amount: '1,357,908.64',
    method: 'bank_transfer',
  });

  // Working together on the same records: comments, a file, and so the
  // member's bell (the admin gave them the task, then commented on it).
  await addComment(admin, { kind: 'project', id: site }, { body: 'The sitemap is ready.' });
  await addComment(admin, { kind: 'task', id: task }, { body: 'Thanks, looks good.' });
  await addComment(admin, { kind: 'client', id: acme }, { body: 'Prefers calls to email.' });
  brief = (
    await addFile(
      admin,
      { kind: 'project', id: site },
      { name: 'brief.txt', type: 'text/plain', bytes: new TextEncoder().encode('Website brief') },
    )
  ).id;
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
    listLeads: [
      await listLeads(member, { show: 'all' }),
      await listLeads(member, { search: 'bright' }),
      await listLeads(member, { ownerId: member.id }),
    ],
    getLead: [await getLead(member, lead), await getLead(member, lostLead)],
    countOpenLeadsByStage: await countOpenLeadsByStage(member),
    listLeadsAddedSince: await listLeadsAddedSince(member, today, await businessTimeZone()),
    searchEverything: [
      await searchEverything(member, 'website'),
      await searchEverything(member, '8642097'),
      await searchEverything(member, '8,642,097.53'),
      await searchEverything(member, 'budget'),
      await searchEverything(member, 'bright'),
      await searchEverything(member, 'INV'),
      await searchEverything(member, 'inv-0001'),
    ],
    listComments: [
      await listComments(member, { kind: 'project', id: site }),
      await listComments(member, { kind: 'task', id: task }),
      await listComments(member, { kind: 'client', id: acme }),
    ],
    listFiles: await listFiles(member, { kind: 'project', id: site }),
    readFileForDownload: await readFileForDownload(member, brief).then((file) => ({
      name: file.name,
      text: new TextDecoder().decode(file.bytes),
    })),
    listNotifications: await listNotifications(member),
    countUnread: await countUnread(member),
    getMorningEmail: await getMorningEmail(member),
    // Analytics, as a member's page asks for it: work and the team, never money.
    countFinishedTasks: await countFinishedTasks(
      member,
      { from: addDays(today, -31), to: today },
      await businessTimeZone(),
    ),
    workFigures: await workFigures(member, today, await businessTimeZone()),
    teamFigures: await teamFigures(member, today, await businessTimeZone(), 12),
  };
  expect(Object.keys(answers).sort()).toEqual([...SWEPT].sort());

  // The sweep looked at something: the project is in every answer it belongs in.
  expect(answers.listProjects[0]).toHaveLength(1);
  expect(answers.listProjectsDueSoon).toHaveLength(1);
  expect(answers.listActivity[1].length).toBeGreaterThanOrEqual(5);
  expect(answers.searchEverything[0].projects.hits).toHaveLength(1);
  expect(answers.listLeads[0]).toHaveLength(2);
  expect(answers.listLeadsAddedSince).toHaveLength(2);
  expect(answers.listComments.map((thread) => thread.length)).toEqual([1, 1, 1]);
  expect(answers.listFiles).toHaveLength(1);
  expect(answers.listNotifications).toHaveLength(2);
  expect(answers.countFinishedTasks).toBe(1);
  expect(answers.workFigures.activeProjects).toBe(1);
  expect(answers.teamFigures.map(({ id }) => id).sort()).toEqual([admin.id, member.id].sort());

  for (const [name, answer] of Object.entries(answers)) {
    expect(JSON.stringify(answer), name).not.toMatch(TRACE);
  }

  // It is there for the admin, so the sweep is not looking for nothing.
  expect((await getProject(admin, site)).budget).toBe(864209753);
  expect(JSON.stringify(await getProject(admin, site))).toMatch(TRACE);
  expect((await getLead(admin, lead)).estimatedValue).toBe(864209753);
  const adminsTimeline = JSON.stringify(await listActivity(admin, { projectId: site }));
  expect(adminsTimeline).toMatch(/invoice_sent/);
  expect(adminsTimeline).toMatch(/payment_recorded/);
  expect((await searchEverything(admin, 'inv-')).invoices.hits).toHaveLength(1);
});

it('a member is refused every read of invoices, payments, money totals and Settings', async () => {
  const reads: Record<string, () => Promise<unknown>> = {
    listInvoices: () => listInvoices(member, {}, today),
    getInvoice: () => getInvoice(member, invoice),
    moneyTotals: () => moneyTotals(member, { clientId: acme }, today),
    receivedThisMonth: () => receivedThisMonth(member, today),
    receivedIn: () => receivedIn(member, { from: addDays(today, -31), to: today }),
    moneyFigures: () => moneyFigures(member, today, 12),
    getSettings: () => getSettings(member),
    readLogo: () => readLogo(member),
    renderInvoicePdf: () => renderInvoicePdf(member, invoice),
  };
  expect(Object.keys(reads).sort()).toEqual([...REFUSED].sort());
  for (const [name, read] of Object.entries(reads)) {
    await expect(read(), name).rejects.toThrow(ForbiddenError);
  }
  // The same reads work for an admin, so the refusals are about the member.
  expect((await getInvoice(admin, invoice)).total).toBe(864209753);
  expect((await moneyTotals(admin, { clientId: acme }, today)).paid).toBe(135790864);
});

it('a member is refused every change to invoices, payments and Settings, and nothing changes', async () => {
  const draft = (
    await createInvoice(admin, {
      clientId: acme,
      issueDate: today,
      dueDate: addDays(today, 14),
      lines: [{ description: 'Hosting', quantity: '1', unitPrice: '100' }],
    })
  ).id;
  const [payment] = (await getInvoice(admin, invoice)).payments;
  const before = await getInvoice(admin, invoice);
  const changes: Record<string, () => Promise<unknown>> = {
    createInvoice: () =>
      createInvoice(member, {
        clientId: acme,
        issueDate: today,
        dueDate: today,
        lines: [{ description: 'Hosting', quantity: '1', unitPrice: '100' }],
      }),
    updateInvoice: () => invoicesService.updateInvoice(member, draft, { notes: 'Changed' }),
    deleteInvoice: () => invoicesService.deleteInvoice(member, draft),
    markInvoiceSent: () => markInvoiceSent(member, draft),
    voidInvoice: () => invoicesService.voidInvoice(member, invoice),
    recordPayment: () =>
      recordPayment(member, invoice, { date: today, amount: '1', method: 'cash' }),
    deletePayment: () => invoicesService.deletePayment(member, payment.id),
    updateSettings: () => settingsService.updateSettings(member, { businessName: 'Taken over' }),
    setLogo: () =>
      settingsService.setLogo(member, { type: 'image/png', bytes: new Uint8Array([137, 80]) }),
    removeLogo: () => settingsService.removeLogo(member),
  };
  for (const [name, change] of Object.entries(changes)) {
    await expect(change(), name).rejects.toThrow(ForbiddenError);
  }
  expect(await getInvoice(admin, invoice)).toEqual(before);
  expect((await getInvoice(admin, draft)).status).toBe('draft');
  expect((await getSettings(admin)).businessName).not.toBe('Taken over');
});

it('every service function is either swept above or one that changes things', () => {
  // A read added later must be added to the sweep before this passes again.
  const modules = [
    clientsService,
    peopleService,
    projectsService,
    tasksService,
    leadsService,
    activityService,
    analyticsService,
    searchService,
    invoicesService,
    totalsService,
    settingsService,
    pdfService,
    commentsService,
    filesService,
    notificationsService,
    preferencesService,
  ];
  const exported = modules.flatMap((module) =>
    Object.entries(module)
      .filter(([, value]) => typeof value === 'function')
      .map(([name]) => name),
  );
  expect(exported.sort()).toEqual([...SWEPT, ...CHANGES, ...REFUSED, ...INTERNAL].sort());
});

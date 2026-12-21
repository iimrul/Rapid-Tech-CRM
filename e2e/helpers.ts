import { expect, type Locator, type Page, type Route } from '@playwright/test';
import { eq } from 'drizzle-orm';
import { db } from '@/db';
import { user } from '@/db/schema';
import { leadName, type LeadStage } from '@/lib/lead-stages';
import { LAST_STAGE, type ServiceType } from '@/lib/project-stages';
import type { TaskPriority } from '@/lib/task-labels';
import type { Viewer } from '@/server/auth/viewer';
import { createClient, setClientStatus, type ClientStatus } from '@/server/clients/service';
import {
  createLead,
  markLeadLost,
  setLeadStage,
  winLead,
} from '@/server/leads/service';
import { createAccount } from '@/server/people/accounts';
import { createProject, setProjectStage, setProjectStatus } from '@/server/projects/service';
import { createTask } from '@/server/tasks/service';
import { todayIn } from '@/lib/dates';
import { defaultTimeZone } from '@/server/today';
import { resetDb } from '../tests/helpers/db';
import { PEOPLE, type PersonKey } from './fixtures';

/** Empties crm_e2e and puts the three test people back. */
export async function reseed(): Promise<void> {
  await resetDb();
  await createAccount({ ...PEOPLE.admin, role: 'admin', mustChangePassword: false });
  await createAccount({ ...PEOPLE.member, role: 'member', mustChangePassword: false });
  await createAccount({ ...PEOPLE.newcomer, role: 'member', mustChangePassword: true });
}

/** Signs in through the real form and waits until the sign-in page is left. */
export async function signIn(page: Page, who: PersonKey): Promise<void> {
  await page.goto('/sign-in');
  await page.getByLabel('Email').fill(PEOPLE[who].email);
  await page.getByLabel('Password').fill(PEOPLE[who].password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.waitForURL((url) => !url.pathname.startsWith('/sign-in'));
}

/**
 * Pages visited earlier stay in the document, hidden, so that going back to
 * them is instant. Text and label locators would find those copies too; this
 * keeps only what is on screen.
 */
export const shown = (locator: Locator): Locator => locator.filter({ visible: true });

/** On a phone the menu is a drawer: opens it, so its links can be clicked. */
export async function openMenuIfPhone(page: Page, project: string): Promise<void> {
  if (project === 'phone') await page.getByRole('button', { name: 'Open menu' }).click();
}

/** A tab of the open record: a link in the navigation named "Sections". */
export const tab = (page: Page, name: string): Locator =>
  page.getByRole('navigation', { name: 'Sections' }).getByRole('link', { name, exact: true });

/** What a screen says when the server gave no answer. */
export const NOT_REACHED = /Could not reach the server/;

/** One of the test people, as the services see someone who is signed in. */
export async function viewerOf(who: PersonKey): Promise<Viewer> {
  const [person] = await db
    .select({
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      mustChangePassword: user.mustChangePassword,
    })
    .from(user)
    .where(eq(user.email, PEOPLE[who].email));
  if (!person) throw new Error(`The test person "${who}" is not in the database.`);
  return { ...person, role: person.role === 'admin' ? 'admin' : 'member' };
}

/**
 * Adds a client through the service, as the member, and gives back its id.
 * `contactName` adds a first contact of that name.
 */
export async function seedClient(
  name: string,
  more: { status?: ClientStatus; ownerId?: string; contactName?: string } = {},
): Promise<string> {
  const member = await viewerOf('member');
  const { id } = await createClient(member, {
    name,
    ownerId: more.ownerId,
    ...(more.contactName === undefined ? {} : { firstContact: { name: more.contactName } }),
  });
  if (more.status === 'inactive') await setClientStatus(member, id, 'inactive');
  return id;
}

/**
 * Adds a project through the service (websites & software unless told
 * otherwise), as the member unless `as` says otherwise: a budget needs the
 * admin.
 */
export async function seedProject(
  input: {
    name: string;
    clientId: string;
    serviceType?: ServiceType;
    dueDate?: string;
    ownerId?: string;
    budget?: string;
    status?: 'completed' | 'cancelled';
  },
  as: PersonKey = 'member',
): Promise<string> {
  const viewer = await viewerOf(as);
  const { id } = await createProject(viewer, {
    name: input.name,
    clientId: input.clientId,
    serviceType: input.serviceType ?? 'web_software',
    dueDate: input.dueDate,
    ownerId: input.ownerId,
    ...(input.budget === undefined ? {} : { budget: input.budget }),
  });
  // Completed comes from reaching the last stage; Cancelled is chosen by hand.
  if (input.status === 'completed') await setProjectStage(viewer, id, LAST_STAGE);
  if (input.status === 'cancelled') await setProjectStatus(viewer, id, 'cancelled');
  return id;
}

/**
 * Adds a task through the service, as the member unless `as` says otherwise,
 * and for the member unless `assignee` says otherwise. Gives back its id.
 */
export async function seedTask(
  input: {
    title: string;
    assignee?: PersonKey;
    dueDate?: string;
    priority?: TaskPriority;
    projectId?: string;
    clientId?: string;
    leadId?: string;
  },
  as: PersonKey = 'member',
): Promise<string> {
  const assignee = await viewerOf(input.assignee ?? 'member');
  const { id } = await createTask(await viewerOf(as), {
    title: input.title,
    assigneeId: assignee.id,
    dueDate: input.dueDate,
    priority: input.priority,
    projectId: input.projectId,
    clientId: input.clientId,
    leadId: input.leadId,
  });
  return id;
}

/**
 * Adds a lead through the service, as the member unless `as` says otherwise:
 * an estimated value needs the admin. With `clientId` it is won into that
 * client first (as a lead won before and reopened); then it is moved to
 * `stage`. Won without a client makes a new client of the lead's name.
 */
export async function seedLead(
  input: {
    contactName: string;
    company?: string;
    email?: string;
    phone?: string;
    stage?: LeadStage;
    ownerId?: string;
    services?: ServiceType[];
    estimatedValue?: string;
    clientId?: string;
  },
  as: PersonKey = 'member',
): Promise<string> {
  const viewer = await viewerOf(as);
  const { id } = await createLead(viewer, {
    contactName: input.contactName,
    company: input.company,
    email: input.email,
    phone: input.phone,
    ownerId: input.ownerId,
    services: input.services,
    ...(input.estimatedValue === undefined ? {} : { estimatedValue: input.estimatedValue }),
  });
  if (input.clientId !== undefined) {
    await winLead(viewer, id, { client: 'existing', clientId: input.clientId, addContact: false });
  }
  if (input.stage === 'won' && input.clientId === undefined) {
    await winLead(viewer, id, {
      client: 'new',
      name: leadName({ company: input.company ?? null, contactName: input.contactName }),
      contactName: input.contactName,
    });
  } else if (input.stage === 'lost') {
    await markLeadLost(viewer, id, 'Went with another agency');
  } else if (input.stage !== undefined && input.stage !== 'won') {
    await setLeadStage(viewer, id, input.stage);
  }
  return id;
}

/** Today as the app under test sees it (the browser tests run on UTC). */
// The browser tests never choose a time zone in Settings, so the default one is the business's.
export const e2eToday = (): string => todayIn(defaultTimeZone());

/**
 * Switches an account off straight in the database and leaves its sessions
 * alone: what is left behind if ending them ever fails.
 */
export async function switchOffBehindTheApp(email: string): Promise<void> {
  await db.update(user).set({ active: false }).where(eq(user.email, email));
}

/**
 * From now until the returned function is called, nothing this page asks the
 * server to do gets through (as when the connection drops). Pages still load.
 */
export async function cutOffActions(page: Page): Promise<() => Promise<void>> {
  const cut = (route: Route) =>
    route.request().headers()['next-action']
      ? route.abort('connectionfailed')
      : route.continue();
  await page.route('**/*', cut);
  return () => page.unroute('**/*', cut);
}

/**
 * Opens a menu or a confirmation with `opener` and presses `choice` in it.
 * Menus and dialogs close themselves when their page is put away (in a
 * `useLayoutEffect` cleanup, as the Next.js guides advise), and on the
 * development server React runs that cleanup once more just after their page
 * appears (strict mode): one opened in that first instant shuts again. It is
 * then opened again. Use this for the first menu or confirmation opened after
 * signing in, going to a page, reloading, or arriving on a new record.
 */
export async function openAndChoose(opener: Locator, choice: Locator): Promise<void> {
  await expect(async () => {
    if (!(await choice.isVisible())) await opener.click({ timeout: 2_000 });
    await choice.click({ timeout: 2_000 });
  }).toPass({ timeout: 30_000 });
}

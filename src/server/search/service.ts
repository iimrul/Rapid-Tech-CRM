import { eq, ilike, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { db } from '@/db';
import { clients, contacts, projects, tasks } from '@/db/schema';
import type { Viewer } from '@/server/auth/viewer';
import { asPlainText, assertSignedIn, cleanSearch } from '@/server/shared';

// One search box for the whole app: clients, contacts, projects and tasks by
// name. Everyone signed in may search everything, and nothing here reads
// money: a hit is an id, two lines of text and an address.

export type SearchHit = { id: string; title: string; subtitle: string | null; href: string };
export type SearchGroup = { hits: SearchHit[]; more: boolean };
export type SearchResults = {
  clients: SearchGroup;
  contacts: SearchGroup;
  projects: SearchGroup;
  tasks: SearchGroup;
};

/** How many hits of one kind are shown. */
export const SEARCH_LIMIT = 8;

/** One more than is shown is asked for, to know whether there were more. */
const ASKED = SEARCH_LIMIT + 1;

const group = (hits: SearchHit[]): SearchGroup => ({
  hits: hits.slice(0, SEARCH_LIMIT),
  more: hits.length > SEARCH_LIMIT,
});

/**
 * Everything whose name (or, for a task, title) contains what was typed, in
 * any capitals. Inactive clients, finished projects and done tasks are found
 * too. Each kind comes by name, cut to SEARCH_LIMIT. A blank search finds
 * nothing.
 */
export async function searchEverything(viewer: Viewer, query: string): Promise<SearchResults> {
  assertSignedIn(viewer);
  const search = cleanSearch(typeof query === 'string' ? query : '');
  if (search === '') {
    return { clients: group([]), contacts: group([]), projects: group([]), tasks: group([]) };
  }
  const pattern = `%${asPlainText(search)}%`;
  const ownClient = alias(clients, 'own_client');

  const [foundClients, foundContacts, foundProjects, foundTasks] = await Promise.all([
    db
      .select({ id: clients.id, name: clients.name, status: clients.status })
      .from(clients)
      .where(ilike(clients.name, pattern))
      .orderBy(sql`lower(${clients.name})`, clients.id)
      .limit(ASKED),
    db
      .select({
        id: contacts.id,
        name: contacts.name,
        clientId: contacts.clientId,
        clientName: clients.name,
      })
      .from(contacts)
      .innerJoin(clients, eq(clients.id, contacts.clientId))
      .where(ilike(contacts.name, pattern))
      .orderBy(sql`lower(${contacts.name})`, contacts.id)
      .limit(ASKED),
    db
      .select({ id: projects.id, name: projects.name, clientName: clients.name })
      .from(projects)
      .innerJoin(clients, eq(clients.id, projects.clientId))
      .where(ilike(projects.name, pattern))
      .orderBy(sql`lower(${projects.name})`, projects.id)
      .limit(ASKED),
    db
      .select({
        id: tasks.id,
        title: tasks.title,
        projectName: projects.name,
        clientName: ownClient.name,
      })
      .from(tasks)
      .leftJoin(projects, eq(projects.id, tasks.projectId))
      .leftJoin(ownClient, eq(ownClient.id, tasks.clientId))
      .where(ilike(tasks.title, pattern))
      .orderBy(sql`lower(${tasks.title})`, tasks.id)
      .limit(ASKED),
  ]);

  return {
    clients: group(
      foundClients.map((client) => ({
        id: client.id,
        title: client.name,
        subtitle: client.status === 'inactive' ? 'Inactive' : null,
        href: `/clients/${client.id}`,
      })),
    ),
    contacts: group(
      foundContacts.map((contact) => ({
        id: contact.id,
        title: contact.name,
        subtitle: contact.clientName,
        // A contact has no page of its own: it is on its client's.
        href: `/clients/${contact.clientId}`,
      })),
    ),
    projects: group(
      foundProjects.map((project) => ({
        id: project.id,
        title: project.name,
        subtitle: project.clientName,
        href: `/projects/${project.id}`,
      })),
    ),
    tasks: group(
      foundTasks.map((task) => ({
        id: task.id,
        title: task.title,
        subtitle: task.projectName ?? task.clientName ?? 'General task',
        href: `/tasks/${task.id}`,
      })),
    ),
  };
}

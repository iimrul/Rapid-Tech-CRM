import { desc, eq, ilike, or, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { db } from '@/db';
import { clients, contacts, invoices, leads, projects, tasks } from '@/db/schema';
import { LEAD_STAGE_LABELS, leadName } from '@/lib/lead-stages';
import { canSeeMoney } from '@/server/auth/permissions';
import type { Viewer } from '@/server/auth/viewer';
import { asPlainText, assertSignedIn, cleanSearch } from '@/server/shared';

// One search box for the whole app: leads, clients, contacts, projects and
// tasks by name, and for admins invoices by number. A hit is an id, two lines
// of text and an address: never an amount.

export type SearchHit = { id: string; title: string; subtitle: string | null; href: string };
export type SearchGroup = { hits: SearchHit[]; more: boolean };
export type SearchResults = {
  leads: SearchGroup;
  clients: SearchGroup;
  contacts: SearchGroup;
  projects: SearchGroup;
  tasks: SearchGroup;
  /** Found for admins only; always empty for anyone else. */
  invoices: SearchGroup;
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
 * Everything whose name (for a task, its title; for a lead, its contact's name
 * or its company) contains what was typed, in any capitals. Inactive clients,
 * finished projects, done tasks and won or lost leads are found too. Each kind
 * comes by name, cut to SEARCH_LIMIT. A blank search finds nothing.
 */
export async function searchEverything(viewer: Viewer, query: string): Promise<SearchResults> {
  assertSignedIn(viewer);
  const search = cleanSearch(typeof query === 'string' ? query : '');
  if (search === '') {
    return {
      leads: group([]),
      clients: group([]),
      contacts: group([]),
      projects: group([]),
      tasks: group([]),
      invoices: group([]),
    };
  }
  const pattern = `%${asPlainText(search)}%`;
  const ownClient = alias(clients, 'own_client');

  const [foundLeads, foundClients, foundContacts, foundProjects, foundTasks, foundInvoices] =
    await Promise.all([
      db
        .select({
          id: leads.id,
          contactName: leads.contactName,
          company: leads.company,
          stage: leads.stage,
        })
        .from(leads)
        .where(or(ilike(leads.contactName, pattern), ilike(leads.company, pattern)))
        .orderBy(sql`lower(coalesce(${leads.company}, ${leads.contactName}))`, leads.id)
        .limit(ASKED),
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
      // Admins only: anyone else gets no invoice at all.
      canSeeMoney(viewer)
        ? db
            .select({ id: invoices.id, number: invoices.number, clientName: clients.name })
            .from(invoices)
            .innerJoin(clients, eq(clients.id, invoices.clientId))
            .where(ilike(invoices.number, pattern))
            .orderBy(desc(invoices.sequence))
            .limit(ASKED)
        : Promise.resolve([]),
    ]);

  return {
    leads: group(
      foundLeads.map((lead) => ({
        id: lead.id,
        title: leadName(lead),
        // A lead called by its company says who to talk to as well.
        subtitle:
          lead.company === null
            ? LEAD_STAGE_LABELS[lead.stage]
            : `${LEAD_STAGE_LABELS[lead.stage]} · ${lead.contactName}`,
        href: `/leads/${lead.id}`,
      })),
    ),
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
    // Only a sent invoice has a number, so a draft is never found here.
    invoices: group(
      foundInvoices.map((invoice) => ({
        id: invoice.id,
        title: invoice.number ?? '',
        subtitle: invoice.clientName,
        href: `/invoices/${invoice.id}`,
      })),
    ),
  };
}

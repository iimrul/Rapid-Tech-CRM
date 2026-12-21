import type { LeadStage } from '@/lib/lead-stages';
import type { Choice } from '@/lib/person-choices';
import type { ProjectStatus } from '@/lib/project-stages';
import type { ClientStatus } from '@/server/clients/service';

// A task is linked to one project, one client, one lead, or nothing. The
// forms offer that as one select, so two links can never be chosen at once.
// Its values are read back by linkFromField in src/server/tasks/forms.ts.

/**
 * The choices of "Linked to": nothing, then the projects, the clients and the
 * leads. A finished project, an inactive client or a won or lost lead is
 * offered only when the task has it already or was started from it, and says
 * so after its name.
 */
export function linkChoices(
  projects: { id: string; name: string; clientName: string; status?: ProjectStatus }[],
  clients: { id: string; name: string; status?: ClientStatus }[],
  leads: { id: string; name: string; stage?: LeadStage }[],
): Choice[] {
  return [
    { value: '', label: 'Nothing (a general task)' },
    ...projects.map((project) => ({
      value: `project:${project.id}`,
      label: `Project · ${project.name} (${project.clientName})${stateOf(project.status)}`,
    })),
    ...clients.map((client) => ({
      value: `client:${client.id}`,
      label: `Client · ${client.name}${stateOf(client.status)}`,
    })),
    ...leads.map((lead) => ({
      value: `lead:${lead.id}`,
      label: `Lead · ${lead.name}${stateOf(lead.stage)}`,
    })),
  ];
}

/** " · completed", " · cancelled", " · inactive", " · won" or " · lost"; nothing when open. */
function stateOf(status: ProjectStatus | ClientStatus | LeadStage | undefined): string {
  return status === 'completed' ||
    status === 'cancelled' ||
    status === 'inactive' ||
    status === 'won' ||
    status === 'lost'
    ? ` · ${status}`
    : '';
}

/** The choice a task has now. A project's task shows its client too, but is linked to the project. */
export function linkValue(task: {
  projectId: string | null;
  clientId: string | null;
  leadId: string | null;
  linkedTo: 'project' | 'client' | 'lead' | null;
}): string {
  if (task.linkedTo === 'project' && task.projectId) return `project:${task.projectId}`;
  if (task.linkedTo === 'client' && task.clientId) return `client:${task.clientId}`;
  if (task.linkedTo === 'lead' && task.leadId) return `lead:${task.leadId}`;
  return '';
}

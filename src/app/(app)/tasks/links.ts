import type { Choice } from '@/lib/person-choices';

// A task is linked to one project, one client, or nothing. The forms offer
// that as one select, so two links can never be chosen at once. Its values
// are read back by linkFromField in src/server/tasks/forms.ts.

/** The choices of "Linked to": nothing, then the projects, then the clients. */
export function linkChoices(
  projects: { id: string; name: string; clientName: string }[],
  clients: { id: string; name: string }[],
): Choice[] {
  return [
    { value: '', label: 'Nothing (a general task)' },
    ...projects.map((project) => ({
      value: `project:${project.id}`,
      label: `Project · ${project.name} (${project.clientName})`,
    })),
    ...clients.map((client) => ({ value: `client:${client.id}`, label: `Client · ${client.name}` })),
  ];
}

/** The choice a task has now. A project's task shows its client too, but is linked to the project. */
export function linkValue(task: {
  projectId: string | null;
  clientId: string | null;
  linkedTo: 'project' | 'client' | null;
}): string {
  if (task.linkedTo === 'project' && task.projectId) return `project:${task.projectId}`;
  if (task.linkedTo === 'client' && task.clientId) return `client:${task.clientId}`;
  return '';
}

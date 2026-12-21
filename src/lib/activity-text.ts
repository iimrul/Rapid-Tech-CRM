import type { ActivityEntry } from '@/server/activity/service';

// A timeline line in words, and where it leads. (Only types are taken from
// the server files, so this is safe to use in the browser.)

const NO_OWNER = 'no owner';

/**
 * The words after the actor's name: "added client Acme". Things are called
 * what they were called then (the line's own detail), except the client or
 * project the line is about, which goes by its name now.
 */
export function describeActivity(
  entry: Pick<ActivityEntry, 'kind' | 'detail' | 'clientName' | 'projectName'>,
): string {
  const { detail } = entry;
  const client = entry.clientName ?? 'a client';
  const project = entry.projectName ?? 'a project';

  switch (entry.kind) {
    case 'client_created':
      return `added client ${detail.name ?? client}`;
    case 'client_owner_changed':
      return `changed the owner of ${client} from ${detail.from ?? NO_OWNER} to ${detail.to ?? NO_OWNER}`;
    case 'project_created':
      return `created project ${detail.name ?? project}`;
    case 'project_stage_changed':
      return `moved ${project} from ${detail.from ?? '?'} to ${detail.to ?? '?'}`;
    case 'project_owner_changed':
      return `changed the owner of ${project} from ${detail.from ?? NO_OWNER} to ${detail.to ?? NO_OWNER}`;
    case 'task_added':
      return `added task ${detail.title ?? ''}`.trimEnd();
    case 'task_completed':
      return `completed task ${detail.title ?? ''}`.trimEnd();
  }
}

/** Where a line links: its task if it still has one, else its project, else its client. */
export function activityHref(
  entry: Pick<ActivityEntry, 'taskId' | 'projectId' | 'clientId'>,
): string | null {
  if (entry.taskId) return `/tasks/${entry.taskId}`;
  if (entry.projectId) return `/projects/${entry.projectId}`;
  if (entry.clientId) return `/clients/${entry.clientId}`;
  return null;
}

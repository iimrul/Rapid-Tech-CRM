import { notFound } from 'next/navigation';
import { personChoices, type Choice } from '@/lib/person-choices';
import type { Viewer } from '@/server/auth/viewer';
import { listClients } from '@/server/clients/service';
import { listPeople } from '@/server/people/service';
import { listProjects } from '@/server/projects/service';
import { NotFoundError } from '@/server/result';
import { getTask, type TaskDetail } from '@/server/tasks/service';
import { linkChoices, linkValue } from './links';

// What the task pages of both sections (Tasks and My Work) need.

/** The task at this address, or the not-found page for a mistyped address or a deleted task. */
export async function openTask(viewer: Viewer, id: string): Promise<TaskDetail> {
  try {
    return await getTask(viewer, id);
  } catch (error) {
    if (error instanceof NotFoundError) notFound();
    throw error;
  }
}

/**
 * What a task form offers: who can do the task, and what it can be linked to.
 * Active people, projects that are Active or On hold and Active clients, plus
 * whatever the task has now, so saving another field never takes that away,
 * and the project or client a new task was started from ("project:…" or
 * "client:…"), even a finished one: New task is on every project's page.
 * Only ids, names and states come out: these lists are sent to the browser.
 */
export async function taskChoices(
  viewer: Viewer,
  task: TaskDetail | null,
  startedFrom = '',
): Promise<{ assignees: Choice[]; links: Choice[] }> {
  const [people, allProjects, allClients] = await Promise.all([
    listPeople(viewer),
    listProjects(viewer, { status: 'all' }),
    listClients(viewer, { status: 'all' }),
  ]);

  const kept = new Set([task ? linkValue(task) : '', startedFrom].filter((value) => value !== ''));
  const projects = allProjects.filter(
    (project) =>
      project.status === 'active' ||
      project.status === 'on_hold' ||
      kept.has(`project:${project.id}`),
  );
  const clients = allClients.filter(
    (client) => client.status === 'active' || kept.has(`client:${client.id}`),
  );

  return {
    assignees: personChoices(people, task?.assigneeId ?? null, null),
    links: linkChoices(projects, clients),
  };
}

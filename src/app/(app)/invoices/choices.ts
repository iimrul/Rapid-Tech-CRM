import type { Choice } from '@/lib/person-choices';
import type { Viewer } from '@/server/auth/viewer';
import { listClients } from '@/server/clients/service';
import { listProjects } from '@/server/projects/service';
import type { ProjectChoice } from './invoice-form';

/**
 * The clients an invoice can be for (every one, inactive ones too: a past
 * client can still be billed) and their projects. Only ids and names go to
 * the browser.
 */
export async function invoiceChoices(
  viewer: Viewer,
): Promise<{ clients: Choice[]; projects: ProjectChoice[] }> {
  const [clients, projects] = await Promise.all([
    listClients(viewer, { status: 'all' }),
    listProjects(viewer, { status: 'all' }),
  ]);
  return {
    clients: clients.map((client) => ({ value: client.id, label: client.name })),
    projects: projects.map((project) => ({
      id: project.id,
      name: project.name,
      clientId: project.clientId,
    })),
  };
}

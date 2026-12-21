import type { ProjectInput } from './schema';

// Turns what a browser form sends into the shapes the service takes. Nothing
// is checked here: the service does that.

function text(form: FormData, name: string): string {
  const value = form.get(name);
  return typeof value === 'string' ? value : '';
}

/**
 * The new-project form. The budget is carried only when the form has that
 * field, which only an admin's form does: the service refuses a budget from
 * anyone else, whatever it says.
 */
export function projectFromForm(form: FormData): ProjectInput {
  const input: ProjectInput = {
    name: text(form, 'name'),
    clientId: text(form, 'clientId'),
    serviceType: text(form, 'serviceType'),
    startDate: text(form, 'startDate'),
    dueDate: text(form, 'dueDate'),
    ownerId: text(form, 'ownerId'),
    description: text(form, 'description'),
  };
  if (form.has('budget')) input.budget = text(form, 'budget');
  return input;
}

const PROJECT_FIELDS = [
  'name',
  'clientId',
  'serviceType',
  'startDate',
  'dueDate',
  'ownerId',
  'description',
  'budget',
] as const;

/**
 * An edit to a project: only the fields the form carries. A project's page
 * sends just what was changed on it, so that saving one field does not put
 * back an old copy of another that a colleague has changed since.
 */
export function projectChangesFromForm(form: FormData): Partial<ProjectInput> {
  const changes: Partial<ProjectInput> = {};
  for (const field of PROJECT_FIELDS) {
    if (form.has(field)) changes[field] = text(form, field);
  }
  return changes;
}

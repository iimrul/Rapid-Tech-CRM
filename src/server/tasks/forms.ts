import type { TaskInput } from './schema';

// Turns what a browser form sends into the shapes the service takes. Nothing
// is checked here: the service does that.

function text(form: FormData, name: string): string {
  const value = form.get(name);
  return typeof value === 'string' ? value : '';
}

type TaskLink = { projectId: string | null; clientId: string | null };

/**
 * The form's "Linked to" is one select, so a task cannot be given two links.
 * Its values are "" (nothing: a general task), "project:{id}" and
 * "client:{id}". Anything else counts as nothing.
 */
export function linkFromField(value: string): TaskLink {
  const cut = value.indexOf(':');
  const kind = cut === -1 ? '' : value.slice(0, cut);
  const id = cut === -1 ? '' : value.slice(cut + 1);
  if (id !== '' && kind === 'project') return { projectId: id, clientId: null };
  if (id !== '' && kind === 'client') return { projectId: null, clientId: id };
  return { projectId: null, clientId: null };
}

/**
 * The new-task form. A priority or a status is carried only when the form
 * has that field; left out, the service applies its own (Medium, To do).
 */
export function taskFromForm(form: FormData): TaskInput {
  const input: TaskInput = {
    title: text(form, 'title'),
    description: text(form, 'description'),
    assigneeId: text(form, 'assigneeId'),
    dueDate: text(form, 'dueDate'),
    ...linkFromField(text(form, 'link')),
  };
  if (form.has('priority')) input.priority = text(form, 'priority');
  if (form.has('status')) input.status = text(form, 'status');
  return input;
}

const TASK_FIELDS = [
  'title',
  'description',
  'assigneeId',
  'dueDate',
  'priority',
  'status',
] as const;

/**
 * An edit to a task: only the fields the form carries. A task's page sends
 * just what was changed on it, so that saving one field does not put back an
 * old copy of another that a colleague has changed since. A changed link
 * carries both of its halves, so the old one is always cleared.
 */
export function taskChangesFromForm(form: FormData): Partial<TaskInput> {
  const changes: Partial<TaskInput> = {};
  for (const field of TASK_FIELDS) {
    if (form.has(field)) changes[field] = text(form, field);
  }
  if (form.has('link')) Object.assign(changes, linkFromField(text(form, 'link')));
  return changes;
}

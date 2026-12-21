import type { TaskInput } from './schema';

// Turns what a browser form sends into the shapes the service takes. Nothing
// is checked here: the service does that.

function text(form: FormData, name: string): string {
  const value = form.get(name);
  return typeof value === 'string' ? value : '';
}

type TaskLink = { projectId: string | null; clientId: string | null; leadId: string | null };

const NO_LINK: TaskLink = { projectId: null, clientId: null, leadId: null };

/**
 * The form's "Linked to" is one select, so a task cannot be given two links.
 * Its values are "" (nothing: a general task), "project:{id}", "client:{id}"
 * and "lead:{id}". Anything else counts as nothing. All three halves always
 * come back, so a changed link clears the old one whatever kind it was.
 */
export function linkFromField(value: string): TaskLink {
  const cut = value.indexOf(':');
  const kind = cut === -1 ? '' : value.slice(0, cut);
  const id = cut === -1 ? '' : value.slice(cut + 1);
  if (id === '') return NO_LINK;
  if (kind === 'project') return { ...NO_LINK, projectId: id };
  if (kind === 'client') return { ...NO_LINK, clientId: id };
  if (kind === 'lead') return { ...NO_LINK, leadId: id };
  return NO_LINK;
}

/**
 * The new-task form. A priority, a status or a rhythm is carried only when
 * the form has that field; left out, the service applies its own (Medium, To
 * do, does not repeat).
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
  if (form.has('repeatUnit')) input.repeatUnit = text(form, 'repeatUnit');
  if (form.has('repeatEvery')) input.repeatEvery = text(form, 'repeatEvery');
  return input;
}

const TASK_FIELDS = [
  'title',
  'description',
  'assigneeId',
  'dueDate',
  'priority',
  'status',
  'repeatUnit',
  'repeatEvery',
] as const;

/**
 * An edit to a task: only the fields the form carries. A task's page sends
 * just what was changed on it, so that saving one field does not put back an
 * old copy of another that a colleague has changed since. A changed link
 * carries all three of its halves, so the old one is always cleared.
 */
export function taskChangesFromForm(form: FormData): Partial<TaskInput> {
  const changes: Partial<TaskInput> = {};
  for (const field of TASK_FIELDS) {
    if (form.has(field)) changes[field] = text(form, field);
  }
  if (form.has('link')) Object.assign(changes, linkFromField(text(form, 'link')));
  return changes;
}

import type { LeadInput, WinChoice } from './schema';

// Turns what a browser form sends into the shapes the service takes. Nothing
// is checked here: the service does that.

function text(form: FormData, name: string): string {
  const value = form.get(name);
  return typeof value === 'string' ? value : '';
}

/**
 * The ticked kinds of work. The form always sends an empty "services" value
 * as well, so that ticking none still says "none" (a box left unticked sends
 * nothing at all).
 */
function services(form: FormData): string[] {
  return form
    .getAll('services')
    .filter((value): value is string => typeof value === 'string' && value !== '');
}

/**
 * The new-lead form. The estimated value is carried only when the form has
 * that field, which only an admin's form does: the service refuses a value
 * from anyone else, whatever it says.
 */
export function leadFromForm(form: FormData): LeadInput {
  const input: LeadInput = {
    contactName: text(form, 'contactName'),
    company: text(form, 'company'),
    email: text(form, 'email'),
    phone: text(form, 'phone'),
    source: text(form, 'source'),
    services: services(form),
    ownerId: text(form, 'ownerId'),
    notes: text(form, 'notes'),
  };
  if (form.has('estimatedValue')) input.estimatedValue = text(form, 'estimatedValue');
  return input;
}

const LEAD_FIELDS = [
  'contactName',
  'company',
  'email',
  'phone',
  'source',
  'ownerId',
  'notes',
  'estimatedValue',
] as const;

/**
 * An edit to a lead: only the fields the form carries. A lead's page sends
 * just what was changed on it, so that saving one field does not put back an
 * old copy of another that a colleague has changed since.
 */
export function leadChangesFromForm(form: FormData): Partial<LeadInput> {
  const changes: Partial<LeadInput> = {};
  for (const field of LEAD_FIELDS) {
    if (form.has(field)) changes[field] = text(form, field);
  }
  if (form.has('services')) changes.services = services(form);
  return changes;
}

/**
 * The win dialog: a new client with the contact's details, or an existing
 * client and whether to add the lead's contact to it (a ticked box sends "on";
 * an unticked one sends nothing). Anything but "new" is taken as an existing
 * client, whose choice the service checks.
 */
export function winChoiceFromForm(form: FormData): WinChoice {
  if (text(form, 'client') === 'new') {
    return {
      client: 'new',
      name: text(form, 'name'),
      contactName: text(form, 'contactName'),
      email: text(form, 'email'),
      phone: text(form, 'phone'),
    };
  }
  return {
    client: 'existing',
    clientId: text(form, 'clientId'),
    addContact: form.get('addContact') === 'on',
  };
}

import type { ClientInput, ContactInput } from './schema';

// Turns what a browser form sends into the shapes the service takes. Nothing
// is checked here: the service does that.

function text(form: FormData, name: string): string {
  const value = form.get(name);
  return typeof value === 'string' ? value : '';
}

/** The company fields of the new-client form and of a client's own page. */
export function clientFromForm(form: FormData): ClientInput {
  return {
    name: text(form, 'name'),
    industry: text(form, 'industry'),
    website: text(form, 'website'),
    address: text(form, 'address'),
    ownerId: text(form, 'ownerId'),
    notes: text(form, 'notes'),
  };
}

/** The contact fields, wherever they appear. */
export function contactFromForm(form: FormData): ContactInput {
  return {
    name: text(form, 'contact.name'),
    jobTitle: text(form, 'contact.jobTitle'),
    email: text(form, 'contact.email'),
    phone: text(form, 'contact.phone'),
    mobile: text(form, 'contact.mobile'),
  };
}

/** The new-client form's contact, or nothing when every one of its fields was left blank. */
export function firstContactFromForm(form: FormData): ContactInput | undefined {
  const contact = contactFromForm(form);
  const filled = Object.values(contact).some((value) => (value ?? '').trim() !== '');
  return filled ? contact : undefined;
}

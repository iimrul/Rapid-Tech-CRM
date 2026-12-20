'use client';

import { Dialog } from '@/components/ui/dialog';
import { TextField } from '@/components/ui/fields';
import { PillButton } from '@/components/ui/pill-button';
import { useSendForm } from '@/components/ui/use-send-form';
import { addContactAction, updateContactAction } from '@/server/clients/actions';
import type { Contact } from '@/server/clients/service';

type ContactFieldsProps = {
  /** The contact being edited. Leave out for a new one. */
  contact?: Contact;
  /** Keyed by field: name, jobTitle, email, phone, mobile. */
  errors: Record<string, string>;
  nameRequired?: boolean;
};

/** A contact's fields: in the contact dialog and on the new-client form. */
export function ContactFields({ contact, errors, nameRequired = false }: ContactFieldsProps) {
  return (
    <>
      <TextField
        label="Name"
        name="contact.name"
        defaultValue={contact?.name ?? ''}
        maxLength={200}
        autoComplete="off"
        required={nameRequired}
        error={errors.name}
      />
      <TextField
        label="Job title"
        name="contact.jobTitle"
        defaultValue={contact?.jobTitle ?? ''}
        maxLength={100}
        autoComplete="off"
        error={errors.jobTitle}
      />
      <TextField
        label="Email"
        name="contact.email"
        type="email"
        defaultValue={contact?.email ?? ''}
        maxLength={254}
        autoComplete="off"
        error={errors.email}
      />
      <TextField
        label="Phone"
        name="contact.phone"
        type="tel"
        defaultValue={contact?.phone ?? ''}
        maxLength={50}
        autoComplete="off"
        error={errors.phone}
      />
      <TextField
        label="Mobile"
        name="contact.mobile"
        type="tel"
        defaultValue={contact?.mobile ?? ''}
        maxLength={50}
        autoComplete="off"
        error={errors.mobile}
      />
    </>
  );
}

type ContactFormProps = {
  clientId: string;
  contact?: Contact;
  onDone: () => void;
};

function ContactForm({ clientId, contact, onDone }: ContactFormProps) {
  const { submit, pending, refusal, errors } = useSendForm(
    (form) => (contact ? updateContactAction(contact.id, form) : addContactAction(clientId, form)),
    onDone,
  );
  const hasFieldErrors = Object.keys(errors).length > 0;

  return (
    <form onSubmit={submit} className="flex flex-col gap-5">
      <ContactFields contact={contact} errors={errors} nameRequired />
      {refusal && !hasFieldErrors ? (
        <p role="alert" className="text-sm text-danger">
          {refusal.error}
        </p>
      ) : null}
      <div className="flex justify-end">
        <PillButton type="submit" variant="primary" disabled={pending}>
          {contact ? 'Save contact' : 'Add contact'}
        </PillButton>
      </div>
    </form>
  );
}

type ContactDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  clientId: string;
  /** The contact to edit. Leave out to add one. */
  contact?: Contact;
};

export function ContactDialog({ open, onOpenChange, clientId, contact }: ContactDialogProps) {
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={contact ? 'Edit contact' : 'Add contact'}
    >
      {/* The form lives only while the dialog is open, so it starts clean each time. */}
      <ContactForm clientId={clientId} contact={contact} onDone={() => onOpenChange(false)} />
    </Dialog>
  );
}

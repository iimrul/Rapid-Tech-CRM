'use client';

import { Ellipsis, Mail, Phone, Smartphone, type LucideIcon } from 'lucide-react';
import { useLayoutEffect, useState, useTransition } from 'react';
import { answerOf } from '@/components/ui/answer-of';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { IconButton } from '@/components/ui/icon-button';
import { Menu, type MenuItemSpec } from '@/components/ui/menu';
import { makePrimaryContactAction, removeContactAction } from '@/server/clients/actions';
import type { Contact } from '@/server/clients/service';
import type { ActionResult } from '@/server/result';
import { ContactDialog } from './contact-dialog';

type WayToReachProps = {
  icon: LucideIcon;
  label: string;
  href: string;
  children: string;
};

function WayToReach({ icon: Icon, label, href, children }: WayToReachProps) {
  return (
    <div className="flex min-w-0 items-center gap-2 text-sm">
      <dt className="shrink-0 text-ink-soft">
        <Icon aria-hidden="true" className="size-3.5" />
        <span className="sr-only">{label}</span>
      </dt>
      <dd className="min-w-0 truncate">
        <a href={href} className="underline-offset-2 hover:underline">
          {children}
        </a>
      </dd>
    </div>
  );
}

const dialable = (number: string) => number.replace(/[^\d+]/g, '');

type ContactsCardProps = {
  clientId: string;
  contacts: Contact[];
  /** Told the reason when something is refused, and null when it goes through. */
  onResult: (error: string | null) => void;
};

/** The people we talk to at this client, each with a menu to edit, promote or remove them. */
export function ContactsCard({ clientId, contacts, onResult }: ContactsCardProps) {
  const [editing, setEditing] = useState<Contact | null>(null);
  const [removing, setRemoving] = useState<Contact | null>(null);
  const [pending, startTransition] = useTransition();

  // The page stays in the browser, hidden, after you leave it: put away
  // whatever was open, so it is not waiting there when you come back.
  useLayoutEffect(
    () => () => {
      setEditing(null);
      setRemoving(null);
    },
    [],
  );

  function run(action: () => Promise<ActionResult>) {
    startTransition(async () => {
      const result = await answerOf(action);
      onResult(result.ok ? null : result.error);
    });
  }

  function menuFor(contact: Contact): MenuItemSpec[] {
    return [
      { label: 'Edit', onSelect: () => setEditing(contact) },
      ...(contact.isPrimary
        ? []
        : [
            {
              label: 'Make main contact',
              onSelect: () => run(() => makePrimaryContactAction(contact.id)),
            },
          ]),
      { label: 'Remove', tone: 'danger', onSelect: () => setRemoving(contact) },
    ];
  }

  return (
    <section aria-label="Contacts">
      <Card title="Contacts">
        {contacts.length === 0 ? (
          <p className="text-sm text-ink-soft">No contacts yet. Add one with Add contact.</p>
        ) : (
          <ul className="flex flex-col divide-y divide-line">
            {contacts.map((contact) => (
              <li key={contact.id} className="flex items-start gap-3 py-4 first:pt-0 last:pb-0">
                <Avatar name={contact.name} />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-medium">{contact.name}</p>
                    {contact.isPrimary ? <Badge tone="brand">Main contact</Badge> : null}
                  </div>
                  {contact.jobTitle ? (
                    <p className="text-sm text-ink-soft">{contact.jobTitle}</p>
                  ) : null}
                  <dl className="mt-2 flex flex-col gap-1">
                    {contact.email ? (
                      <WayToReach icon={Mail} label="Email" href={`mailto:${contact.email}`}>
                        {contact.email}
                      </WayToReach>
                    ) : null}
                    {contact.phone ? (
                      <WayToReach
                        icon={Phone}
                        label="Phone"
                        href={`tel:${dialable(contact.phone)}`}
                      >
                        {contact.phone}
                      </WayToReach>
                    ) : null}
                    {contact.mobile ? (
                      <WayToReach
                        icon={Smartphone}
                        label="Mobile"
                        href={`tel:${dialable(contact.mobile)}`}
                      >
                        {contact.mobile}
                      </WayToReach>
                    ) : null}
                  </dl>
                </div>
                <Menu
                  trigger={
                    <IconButton
                      icon={Ellipsis}
                      label={`Actions for ${contact.name}`}
                      disabled={pending}
                    />
                  }
                  items={menuFor(contact)}
                />
              </li>
            ))}
          </ul>
        )}
      </Card>

      {editing ? (
        <ContactDialog
          open
          onOpenChange={(open) => {
            if (!open) setEditing(null);
          }}
          clientId={clientId}
          contact={editing}
        />
      ) : null}

      {removing ? (
        <ConfirmDialog
          open
          onOpenChange={(open) => {
            if (!open) setRemoving(null);
          }}
          title={`Remove ${removing.name}?`}
          description="This contact will be removed from the client. This cannot be undone."
          confirmLabel="Remove contact"
          tone="danger"
          onConfirm={async () => {
            const result = await answerOf(() => removeContactAction(removing.id));
            onResult(result.ok ? null : result.error);
          }}
        />
      ) : null}
    </section>
  );
}

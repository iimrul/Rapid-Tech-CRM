'use client';

import { Archive, RotateCcw, Save, Trash, UserPlus } from 'lucide-react';
import { useId, useLayoutEffect, useState, useTransition, type ReactNode } from 'react';
import { answerOf } from '@/components/ui/answer-of';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { TextAreaField } from '@/components/ui/fields';
import { PillButton } from '@/components/ui/pill-button';
import { Tabs } from '@/components/ui/tabs';
import { useSendForm } from '@/components/ui/use-send-form';
import {
  deleteClientAction,
  setClientStatusAction,
  updateClientAction,
} from '@/server/clients/actions';
import type { ClientDetail } from '@/server/clients/service';
import { CompanyFields } from './client-form';
import { ContactDialog } from './contact-dialog';
import { ContactsCard } from './contacts-card';
import type { OwnerChoice } from './owners';

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-ink-soft">{label}</dt>
      <dd className="truncate text-sm font-medium">{children}</dd>
    </div>
  );
}

const withoutScheme = (address: string) => address.replace(/^https?:\/\//i, '').replace(/\/$/, '');

const NOTHING_CHANGED: ReadonlySet<string> = new Set();

/** The form's data, cut down to the named fields. */
function onlyFields(form: FormData, names: ReadonlySet<string>): FormData {
  const kept = new FormData();
  for (const name of names) {
    const value = form.get(name);
    if (value !== null) kept.set(name, value);
  }
  return kept;
}

type ClientDetailViewProps = {
  client: ClientDetail;
  owners: OwnerChoice[];
  /** Only admins see Delete. The server checks again when it is used. */
  canDelete: boolean;
  /** This page's own address, list filter included: where the Summary tab points. */
  href: string;
};

/** The right-hand panel for one client: action bar, header, and the cards under the Summary tab. */
export function ClientDetailView({ client, owners, canDelete, href }: ClientDetailViewProps) {
  // Other clients' pages may still be in the document, hidden, so the form's
  // id must be this page's own for the Save button to find the right form.
  const formId = useId();
  const [saved, setSaved] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [addingContact, setAddingContact] = useState(false);
  // The names of the fields changed on this page and not saved yet.
  const [changed, setChanged] = useState<ReadonlySet<string>>(NOTHING_CHANGED);
  const [working, startTransition] = useTransition();
  // Only what was changed here is sent, so a save cannot put back an old copy
  // of a field that someone else has changed since this page was opened.
  const details = useSendForm(
    (form) => updateClientAction(client.id, onlyFields(form, changed)),
    () => {
      setSaved(true);
      setChanged(NOTHING_CHANGED);
    },
  );
  const inactive = client.status === 'inactive';
  const problem = details.refusal?.error ?? actionError;

  // A page that was visited is kept, hidden, so that going back to it is
  // instant. A dialog left open should not be waiting there on return.
  useLayoutEffect(() => () => setAddingContact(false), []);

  // What is stored, as one string. The form is rebuilt from it whenever it
  // changes (a save tidies what was typed; a colleague saves something), but
  // never while this page has changes of its own that are not saved yet.
  const stored = JSON.stringify([
    client.name,
    client.industry,
    client.website,
    client.address,
    client.ownerId,
    client.notes,
  ]);
  const [formShows, setFormShows] = useState(stored);
  if (formShows !== stored && changed.size === 0) setFormShows(stored);

  function noteChange(field: string) {
    setSaved(false);
    if (field === '') return;
    // Built on the latest set, so two fields changed in quick succession both count.
    setChanged((before) => (before.has(field) ? before : new Set(before).add(field)));
  }

  function toggleStatus() {
    startTransition(async () => {
      const result = await answerOf(() =>
        setClientStatusAction(client.id, inactive ? 'active' : 'inactive'),
      );
      setActionError(result.ok ? null : result.error);
    });
  }

  async function deleteClient() {
    // When the client is deleted, the server sends the browser back to the list.
    const result = await answerOf(() => deleteClientAction(client.id));
    setActionError(result.ok ? null : result.error);
  }

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <PillButton
          type="submit"
          form={formId}
          variant="primary"
          icon={Save}
          disabled={details.pending}
        >
          Save
        </PillButton>
        <PillButton icon={UserPlus} onClick={() => setAddingContact(true)}>
          Add contact
        </PillButton>
        <PillButton
          icon={inactive ? RotateCcw : Archive}
          disabled={working}
          onClick={toggleStatus}
        >
          {inactive ? 'Set active' : 'Set inactive'}
        </PillButton>
        {canDelete ? (
          <ConfirmDialog
            trigger={<PillButton icon={Trash}>Delete</PillButton>}
            title="Delete this client?"
            description="The client and its contacts will be removed. This cannot be undone."
            confirmLabel="Delete client"
            tone="danger"
            onConfirm={deleteClient}
          />
        ) : null}
        {saved && !problem ? (
          <p role="status" className="ml-2 text-sm text-teal-deep">
            Saved.
          </p>
        ) : null}
      </div>

      {problem ? (
        <p role="alert" className="text-sm text-danger">
          {problem}
        </p>
      ) : null}

      <header className="flex flex-wrap items-center gap-x-8 gap-y-4">
        {/* Wide enough for a name by itself: on a phone the facts move underneath. */}
        <div className="flex min-w-0 flex-[1_1_16rem] items-center gap-4">
          <Avatar name={client.name} size="lg" />
          <div className="min-w-0">
            <h1 className="truncate text-3xl font-medium">{client.name}</h1>
            {inactive ? <Badge className="mt-2">Inactive</Badge> : null}
          </div>
        </div>
        <dl className="flex flex-wrap gap-x-8 gap-y-2">
          <Fact label="Owner">{client.ownerName ?? 'No owner'}</Fact>
          <Fact label="Industry">{client.industry ?? '—'}</Fact>
          {client.website ? (
            <Fact label="Website">
              <a
                href={client.website}
                target="_blank"
                rel="noopener noreferrer"
                className="underline underline-offset-2"
              >
                {withoutScheme(client.website)}
              </a>
            </Fact>
          ) : null}
        </dl>
      </header>

      <Tabs tabs={[{ id: 'summary', label: 'Summary', href }]} activeId="summary" />

      <div className="grid items-start gap-4 xl:grid-cols-2">
        <ContactsCard clientId={client.id} contacts={client.contacts} onResult={setActionError} />

        <form
          id={formId}
          key={formShows}
          onSubmit={details.submit}
          onInput={(event) => noteChange((event.target as { name?: string }).name ?? '')}
          className="flex flex-col gap-4"
        >
          <Card title="Company">
            <div className="flex flex-col gap-5">
              <CompanyFields values={client} owners={owners} errors={details.errors} />
            </div>
          </Card>
          <Card title="Notes">
            <TextAreaField
              label="Notes about this client"
              name="notes"
              defaultValue={client.notes ?? ''}
              rows={5}
              maxLength={5000}
              error={details.errors.notes}
            />
          </Card>
        </form>
      </div>

      <ContactDialog open={addingContact} onOpenChange={setAddingContact} clientId={client.id} />
    </>
  );
}

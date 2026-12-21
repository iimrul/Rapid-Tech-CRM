'use client';

import { Archive, RotateCcw, Save, Trash, UserPlus } from 'lucide-react';
import { useId, useLayoutEffect, useState, useTransition, type ReactNode } from 'react';
import { answerOf } from '@/components/ui/answer-of';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { CountLink } from '@/components/ui/count-link';
import { TextAreaField } from '@/components/ui/fields';
import { PillButton } from '@/components/ui/pill-button';
import { Tabs } from '@/components/ui/tabs';
import { useChangedFields } from '@/components/ui/use-changed-fields';
import { useSendForm } from '@/components/ui/use-send-form';
import type { Choice } from '@/lib/person-choices';
import {
  deleteClientAction,
  setClientStatusAction,
  updateClientAction,
} from '@/server/clients/actions';
import type { ClientDetail } from '@/server/clients/service';
import { CompanyFields } from './client-form';
import { ContactDialog } from './contact-dialog';
import { ContactsCard } from './contacts-card';
import type { ClientTab } from './filter';

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-ink-soft">{label}</dt>
      <dd className="truncate text-sm font-medium">{children}</dd>
    </div>
  );
}

const withoutScheme = (address: string) => address.replace(/^https?:\/\//i, '').replace(/\/$/, '');

type ClientDetailViewProps = {
  client: ClientDetail;
  owners: Choice[];
  /** Only admins see Delete. The server checks again when it is used. */
  canDelete: boolean;
  tab: ClientTab;
  /** What is open for this client: shown on Summary, each a link to its tab. */
  counts: { openProjects: number; openTasks: number };
  /** The leads won into this client, as a card drawn on the server; none, no card. */
  leads?: ReactNode;
  /** What the client's invoices come to, as a card drawn on the server: admins only. */
  money?: ReactNode;
  /**
   * This page's own addresses, list filter included: where the tabs point.
   * Without an address for Invoices (anyone but an admin) there is no such tab.
   */
  tabHrefs: Record<Exclude<ClientTab, 'invoices'>, string> & { invoices?: string };
  /** The body of the Projects, Tasks, Activity or Invoices tab, drawn on the server. */
  children?: ReactNode;
};

/**
 * The right-hand panel for one client: action bar, header, tabs, the cards of
 * the Summary tab, and whatever the page hands in for the other tabs.
 */
export function ClientDetailView({
  client,
  owners,
  canDelete,
  tab,
  counts,
  leads,
  money,
  tabHrefs,
  children,
}: ClientDetailViewProps) {
  // Other clients' pages may still be in the document, hidden, so the form's
  // id must be this page's own for the Save button to find the right form.
  const formId = useId();
  const [saved, setSaved] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [addingContact, setAddingContact] = useState(false);
  const [working, startTransition] = useTransition();
  // What is stored, as one string: the form is rebuilt when it changes, and a
  // save sends only the fields changed on this page (see useChangedFields).
  const fields = useChangedFields(
    JSON.stringify([
      client.name,
      client.industry,
      client.website,
      client.address,
      client.ownerId,
      client.notes,
    ]),
  );
  const details = useSendForm(
    (form) => updateClientAction(client.id, fields.onlyChanged(form)),
    () => {
      setSaved(true);
      fields.clear();
    },
  );
  const inactive = client.status === 'inactive';
  const problem = details.refusal?.error ?? actionError;

  // A page that was visited is kept, hidden, so that going back to it is
  // instant. A dialog left open should not be waiting there on return.
  useLayoutEffect(() => () => setAddingContact(false), []);

  function noteChange(field: string) {
    setSaved(false);
    fields.noteChange(field);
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
        {tab === 'summary' ? (
          <PillButton
            type="submit"
            form={formId}
            variant="primary"
            icon={Save}
            disabled={details.pending}
          >
            Save
          </PillButton>
        ) : null}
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
            description="The client, its contacts, the tasks linked to it, and their comments and files will be removed. This cannot be undone."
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

      <Tabs
        tabs={[
          { id: 'summary', label: 'Summary', href: tabHrefs.summary },
          { id: 'projects', label: 'Projects', href: tabHrefs.projects },
          { id: 'tasks', label: 'Tasks', href: tabHrefs.tasks },
          { id: 'activity', label: 'Activity', href: tabHrefs.activity },
          { id: 'comments', label: 'Comments', href: tabHrefs.comments },
          { id: 'files', label: 'Files', href: tabHrefs.files },
          ...(tabHrefs.invoices === undefined
            ? []
            : [{ id: 'invoices', label: 'Invoices', href: tabHrefs.invoices }]),
        ]}
        activeId={tab}
      />

      {/* The Summary stays in the page, hidden, while another tab is looked
          at: what was typed and not yet saved is still there on return. */}
      <div hidden={tab !== 'summary'} className="grid items-start gap-4 xl:grid-cols-2">
        <div className="flex flex-col gap-4">
          <Card title="At a glance">
            <div className="grid grid-cols-2 gap-3">
              <CountLink
                href={tabHrefs.projects}
                label="Open projects"
                count={counts.openProjects}
              />
              <CountLink href={tabHrefs.tasks} label="Open tasks" count={counts.openTasks} />
            </div>
          </Card>
          {money}
          <ContactsCard
            clientId={client.id}
            contacts={client.contacts}
            onResult={setActionError}
          />
          {leads}
        </div>

        <form
          id={formId}
          key={fields.formKey}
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

      {tab === 'summary' ? null : children}

      <ContactDialog open={addingContact} onOpenChange={setAddingContact} clientId={client.id} />
    </>
  );
}
